import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asc, eq, inArray } from 'drizzle-orm'
import app from '../src/app.js'
import { client, db } from '../src/db/client.js'
import { todoItems, todoLists } from '../src/db/schema.js'

describe('Station 17 - TODO一覧 API をページネーションに対応させよう', () => {
  let createdListIds: number[] = []
  let allListIds: number[] = []
  let listId: number
  let itemIds: number[] = []

  // 200 を確認し、レスポンスの id だけを取り出す
  const fetchIds = async (url: string) => {
    const res = await app.request(url)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { id: number }[]
    return body.map(({ id }) => id)
  }

  beforeAll(async () => {
    const lists = await db
      .insert(todoLists)
      .values(
        [1, 2, 3, 4, 5].map((n) => ({
          title: `Station17 list ${n}`,
          description: `Station17 list description ${n}`,
        }))
      )
      .returning({ id: todoLists.id })
    createdListIds = lists.map(({ id }) => id).sort((a, b) => a - b)
    listId = createdListIds[0]

    const items = await db
      .insert(todoItems)
      .values(
        [1, 2, 3, 4, 5].map((n) => ({
          todoListId: listId,
          title: `Station17 item ${n}`,
          description: `Station17 item description ${n}`,
        }))
      )
      .returning({ id: todoItems.id })
    itemIds = items.map(({ id }) => id).sort((a, b) => a - b)

    // 別リストの item は結果に含まれないこと
    await db.insert(todoItems).values({
      todoListId: createdListIds[1],
      title: 'Station17 other item',
      description: 'other',
    })

    // 先頭の行を更新し、並び順を指定しない実装では id の昇順になりにくい状態にする
    await db
      .update(todoLists)
      .set({ title: 'Station17 list 1 updated' })
      .where(eq(todoLists.id, listId))
    await db
      .update(todoItems)
      .set({ title: 'Station17 item 1 updated' })
      .where(eq(todoItems.id, itemIds[0]))

    // 既存データも含めた全リストの id（昇順）
    const rows = await db.select({ id: todoLists.id }).from(todoLists).orderBy(asc(todoLists.id))
    allListIds = rows.map(({ id }) => id)
  })

  afterAll(async () => {
    try {
      if (createdListIds.length > 0) {
        // list 削除で item も cascade delete
        await db.delete(todoLists).where(inArray(todoLists.id, createdListIds))
      }
    } finally {
      await client.end()
    }
  })

  it('GET /lists should paginate when both page and page_size are given', async () => {
    expect(await fetchIds('/lists?page=1&page_size=2')).toEqual(allListIds.slice(0, 2))
    expect(await fetchIds('/lists?page=2&page_size=2')).toEqual(allListIds.slice(2, 4))
  })

  it('GET /lists should return all lists when page or page_size is missing', async () => {
    expect(await fetchIds('/lists')).toEqual(allListIds)
    expect(await fetchIds('/lists?page=2')).toEqual(allListIds)
    expect(await fetchIds('/lists?page_size=2')).toEqual(allListIds)
  })

  it('GET /lists should return 200 and [] when the page is out of range', async () => {
    const page = allListIds.length + 1
    expect(await fetchIds(`/lists?page=${page}&page_size=1`)).toEqual([])
  })

  it('GET /lists/:listId/items should paginate when both page and page_size are given', async () => {
    const url = `/lists/${listId}/items`
    expect(await fetchIds(`${url}?page=1&page_size=2`)).toEqual(itemIds.slice(0, 2))
    expect(await fetchIds(`${url}?page=2&page_size=2`)).toEqual(itemIds.slice(2, 4))
    // 最終ページは残りの 1 件だけ
    expect(await fetchIds(`${url}?page=3&page_size=2`)).toEqual(itemIds.slice(4))
  })

  it('GET /lists/:listId/items should return all items when page or page_size is missing', async () => {
    const url = `/lists/${listId}/items`
    expect(await fetchIds(url)).toEqual(itemIds)
    expect(await fetchIds(`${url}?page=2`)).toEqual(itemIds)
    expect(await fetchIds(`${url}?page_size=2`)).toEqual(itemIds)
  })

  it('GET /lists/:listId/items should return 200 and [] when out of range or empty', async () => {
    expect(await fetchIds(`/lists/${listId}/items?page=4&page_size=2`)).toEqual([])
    // item が 1 件もないリスト
    expect(await fetchIds(`/lists/${createdListIds[2]}/items?page=1&page_size=2`)).toEqual([])
  })
})
