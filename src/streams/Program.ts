import { FileSystem, HttpRouter, HttpServer, HttpServerResponse } from "@effect/platform"
import { BunFileSystem, BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { /* Console, */ Layer, Schedule, Stream } from "effect"
import * as Effect from "effect/Effect"
import { launch } from "effect/Layer"

const loadLorem = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const data = yield* fs.readFileString("src/lorem.txt")
  return data
})

const streamLorem = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const data = fs.stream("src/lorem.txt")
  return  data.pipe(Stream.decodeText, Stream.splitLines, Stream.map((line) => line.trim()))

}
const parseLorem = function(data: string) {
  const lines = data.split("\n\n").map((line) => line.trim())
  const sentences = lines.map((line) => line.split(". "))
  return sentences
}

const mockResponse = (paragraphs: Array<Array<string>>) => {
  const sentences = paragraphs.flat()
  const stream = Stream.fromIterable(sentences)
  return stream.pipe(Stream.schedule(Schedule.spaced("500 millis")))
}

// const program = Effect.gen(function*() {
//   const data = yield* loadLorem
//   const paragraphs = parseLorem(data)
//
//   const responseStream = mockResponse(paragraphs)
//   const outputIt = responseStream.pipe(Stream.tap((sentence) => Console.log(sentence)))
//   const collected = yield* outputIt.pipe(Stream.runCollect)
//
//   yield* Console.log(`\n\n--- Completed! Total sentences: ${collected.length} ---`)
// })
//
// Effect.runPromise(
//   program.pipe(Effect.provide(BunFileSystem.layer))
// )

const mockEncodedResponse = (paragraphs: Array<Array<string>>) =>
  mockResponse(paragraphs).pipe(Stream.map((sentence) => new TextEncoder().encode(sentence + ".\n")))

const router = HttpRouter.empty.pipe(
  HttpRouter.get(
    "/lorem-stream",
    Effect.gen(function*() {
      const data = yield* loadLorem
      const paragraphs = parseLorem(data)
      const stream = mockEncodedResponse(paragraphs)
      return yield* HttpServerResponse.stream(stream)
    })
  )
)

const httpServer = router.pipe(HttpServer.serve(), HttpServer.withLogAddress)

const mainLayer = Layer.mergeAll(BunFileSystem.layer, BunHttpServer.layer({ port: 42069 }))

const program = httpServer.pipe(Layer.provide(mainLayer), Layer.launch)

BunRuntime.runMain(program)
