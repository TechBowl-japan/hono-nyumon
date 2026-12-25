import { afterAll, describe, expect, it } from 'vitest'
import { asc, eq, inArray } from 'drizzle-orm'
import app from '../src/app.js'
import { client, db } from '../src/db/client.js'
import { todoItems, todoLists } from '../src/db/schema.js'

type TodoListResponse = {
  id: number
  title: string
  description: string | null
  created_at: string
  updated_at: string
}

type TodoItemResponse = {
  id: number
  todo_list_id: number
  title: string
  description: string | null
  status_code: number
  due_at: string | null
  created_at: string
  updated_at: string
}

const readJson = async <T>(response: Response) => (await response.json()) as T

describe('Station 16 - TODOリスト一覧取得 API と TODO項目一覧取得 API を作成しよう', () => {
  afterAll(async () => {
    await client.end()
  })

  it('GET /lists should return all todo lists ordered by id asc', async () => {
    const inserted = await db
      .insert(todoLists)
      .values([
        { title: 'Station16 list 1', description: 'Station16 list description 1' },
        { title: 'Station16 list 2', description: 'Station16 list description 2' },
        { title: 'Station16 list 3', description: 'Station16 list description 3' },
      ])
      .returning({ id: todoLists.id })
    const ids = inserted.map(({ id }) => id).sort((a, b) => a - b)

    try {
      // 先頭の行を更新し、並び順を指定しない実装では id の昇順になりにくい状態にする
      await db
        .update(todoLists)
        .set({ title: 'Station16 list 1 updated' })
        .where(eq(todoLists.id, ids[0]))

      const res = await app.request('/lists')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type') ?? '').toContain('application/json')

      const body = await readJson<TodoListResponse[]>(res)

      // 既存データも含めて、全件が id の昇順で返ること
      const rows = await db.select({ id: todoLists.id }).from(todoLists).orderBy(asc(todoLists.id))
      expect(body.map(({ id }) => id)).toEqual(rows.map(({ id }) => id))

      // 単体取得 API と同じレスポンス形式であること
      expect(body.find(({ id }) => id === ids[1])).toEqual({
        id: ids[1],
        title: 'Station16 list 2',
        description: 'Station16 list description 2',
        created_at: expect.any(String),
        updated_at: expect.any(String),
      })
    } finally {
      await db.delete(todoLists).where(inArray(todoLists.id, ids))
    }
  })

  it('GET /lists/:listId/items should return only items in the list ordered by id asc', async () => {
    const lists = await db
      .insert(todoLists)
      .values([
        { title: 'Station16 item list', description: 'target' },
        { title: 'Station16 other list', description: 'other' },
      ])
      .returning({ id: todoLists.id })
    const [listId, otherListId] = lists.map(({ id }) => id)

    try {
      const inserted = await db
        .insert(todoItems)
        .values([
          { todoListId: listId, title: 'Station16 item 1', description: 'item 1' },
          {
            todoListId: listId,
            title: 'Station16 item 2',
            description: 'item 2',
            statusCode: 2,
            dueAt: new Date('2026-01-10T06:30:13.196Z'),
          },
          { todoListId: listId, title: 'Station16 item 3', description: 'item 3' },
        ])
        .returning({ id: todoItems.id })
      const ids = inserted.map(({ id }) => id).sort((a, b) => a - b)

      await db
        .insert(todoItems)
        .values({ todoListId: otherListId, title: 'Station16 other item', description: 'other' })

      // 先頭の行を更新し、並び順を指定しない実装では id の昇順になりにくい状態にする
      await db
        .update(todoItems)
        .set({ title: 'Station16 item 1 updated' })
        .where(eq(todoItems.id, ids[0]))

      const res = await app.request(`/lists/${listId}/items`)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type') ?? '').toContain('application/json')

      const body = await readJson<TodoItemResponse[]>(res)
      expect(body.map(({ id }) => id)).toEqual(ids)

      // 単体取得 API と同じレスポンス形式であること
      expect(body[0]).toEqual({
        id: ids[0],
        todo_list_id: listId,
        title: 'Station16 item 1 updated',
        description: 'item 1',
        status_code: 1,
        due_at: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      })
      expect(body[1]).toEqual({
        id: ids[1],
        todo_list_id: listId,
        title: 'Station16 item 2',
        description: 'item 2',
        status_code: 2,
        due_at: '2026-01-10T06:30:13.196Z',
        created_at: expect.any(String),
        updated_at: expect.any(String),
      })
    } finally {
      // list 削除で item も cascade delete
      await db.delete(todoLists).where(inArray(todoLists.id, [listId, otherListId]))
    }
  })

  it('GET /lists/:listId/items should return 200 and [] when there are no items', async () => {
    const [list] = await db
      .insert(todoLists)
      .values({ title: 'Station16 empty list', description: 'empty' })
      .returning({ id: todoLists.id })

    try {
      const res = await app.request(`/lists/${list.id}/items`)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual([])
    } finally {
      await db.delete(todoLists).where(eq(todoLists.id, list.id))
    }
  })
})
