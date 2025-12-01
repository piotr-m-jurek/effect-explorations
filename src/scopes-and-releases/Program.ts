import { FileSystem } from "@effect/platform"
import { BunFileSystem, BunRuntime } from "@effect/platform-bun"
import { Array as A, Brand, Console, Effect, Exit, Layer, Ref, Schema } from "effect"

// TODO:
// 1. run a cli with todos
// 2. persist todos to a file, when the program exits - scope finishes
// 3. when displaying all todos use stream, don't load the whole file

type TodoId = number & Brand.Brand<"TodoId">
const TodoId = Brand.nominal<TodoId>()

class TodoSchema extends Schema.Class<TodoSchema>("TodoSchema")({
  id: Schema.Number,
  task: Schema.String,
  completed: Schema.Boolean,
  created_at: Schema.Date,
  updated_at: Schema.Date
}) {}

const StoreSchema = Schema.Struct({
  todos: Schema.Array(TodoSchema)
  // todos: Schema.Array(Schema.Unknown)
})

class TodoService extends Effect.Service<TodoService>()("TodoService", {
  dependencies: [BunFileSystem.layer],
  scoped: Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const store = yield* fs.readFileString("src/scopes-and-releases/data.json").pipe(
      Effect.tryMap({ try: JSON.parse, catch: (error) => new Error(`Failed to parse JSON: ${error}`) }),
      Effect.flatMap(Schema.decodeUnknown(StoreSchema))
    )

    const storeRef = yield* Ref.make(store)

    yield* Effect.addFinalizer(() =>
      Effect.gen(function*() {
        yield* Console.log("Saving to disk...")
        const currentStore = yield* Ref.get(storeRef)
        yield* Console.log(`Current store: ${JSON.stringify(currentStore, null, 2)}`)
        const encoded = yield* Schema.encode(StoreSchema)(currentStore)
        const json = JSON.stringify(encoded, null, 2)
        yield* fs.writeFileString("src/scopes-and-releases/data.json", json)
        yield* Console.log("Todos saved successfully.")
      }).pipe(Effect.catchAll((error) => Console.error(`Failed to save todos: ${error}`)))
    )

    return {
      getStore: () => Ref.get(storeRef),
      listTodos: () => Ref.get(storeRef).pipe(Effect.map((store) => store.todos)),
      getTodoById: (id: TodoId) =>
        Ref.get(storeRef).pipe(
          Effect.map((store) => store.todos.find((todo) => todo.id === id))
        ),

      addTodo: (task: string) =>
        Ref.update(storeRef, (store) => {
          const newId = Math.max(...store.todos.map((todo) => todo.id), 0) + 1
          const now = new Date().toISOString()
          const newTodo = Schema.decodeSync(TodoSchema)({
            id: newId,
            task,
            completed: false,
            created_at: now,
            updated_at: now
          })

          const newTodos = [...store.todos, newTodo]
          return { ...store, todos: newTodos }
        }),

      completeTodo: (id: number) =>
        Ref.update(storeRef, (store) => {
          const now = new Date()
          const index = store.todos.findIndex((todo) => todo.id === id)
          if (index === -1) {
            return store // Todo not found, return the store unchanged
            // TODO: Add error handling
          }
          const newTodos = A.modify(store.todos, index, (todo) => ({
            ...todo,
            completed: true,
            updated_at: now
          }))
          return { ...store, todos: newTodos }
        }),

      removeTodo: (id: number) =>
        Ref.update(storeRef, (store) => {
          const newTodos = store.todos.filter((todo) => todo.id !== id)
          return { ...store, todos: newTodos }
        })
    }
  })
}) {}

const program = Effect.gen(function*() {
  const todoService = yield* TodoService
  yield* todoService.addTodo("task1")
  yield* todoService.addTodo("task2")
  yield* todoService.addTodo("task3")

  const todos = yield* todoService.listTodos()
  yield* Console.log("Current Todos:")
  for (const todo of todos) {
    yield* Console.log(`- [${todo.completed ? "x" : " "}] ${todo.task} (ID: ${todo.id})`)
  }

  yield* todoService.completeTodo(TodoId(2))

  yield* Effect.sleep("3 seconds")

  const updatedTodos = yield* todoService.listTodos()
  yield* Console.log("\nUpdated Todos:")
  for (const todo of updatedTodos) {
    yield* Console.log(`- [${todo.completed ? "x" : " "}] ${todo.task} (ID: ${todo.id})`)
  }
})
BunRuntime.runMain(program.pipe(Effect.provide(TodoService.Default)))
