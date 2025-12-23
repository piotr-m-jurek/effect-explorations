import { Array, Console, Effect, flow, Option, pipe, Schema } from "effect"

const SkipPrefixSchema = <T extends string>(prefix: T) =>
  Schema.transform(
    Schema.TemplateLiteral(Schema.Literal(prefix), Schema.String),
    Schema.String,
    {
      strict: true,
      decode: (str) => str.startsWith(prefix) ? str.slice(prefix.length) : str,
      encode: (str) => `${prefix}${str}` as `${T}${string}`
    }
  )

const KeyValueSchema = <T extends string, U>(key: T, valueSchema: Schema.Schema<U>) =>
  pipe(
    Schema.TemplateLiteralParser(
      Schema.Literal(`${key}=`),
      valueSchema
    ),
    Schema.transform(
      Schema.TaggedStruct(key, { value: valueSchema }),
      {
        strict: true,
        decode: ([, value]) => ({ _tag: key, value } as const),
        encode: (s) => [`${key}=`, s.value] as const
      }
    )
  )

export const BadgeInfoSchema = KeyValueSchema("badge-info", Schema.String)
export const DisplayNameSchema = KeyValueSchema("display-name", Schema.String)
export const BadgesSchema = KeyValueSchema("badges", Schema.String)
export const ColorSchema = KeyValueSchema("color", Schema.String)
export const BitsSchema = KeyValueSchema("bits", Schema.Number)
export const FirstMsgSchema = KeyValueSchema("first-msg", Schema.Number)
export const FlagsSchema = KeyValueSchema("flags", Schema.String)
export const IdSchema = KeyValueSchema("id", Schema.String)
export const ModSchema = KeyValueSchema("mod", Schema.Number)
export const ReturningChatterSchema = KeyValueSchema("returning-chatter", Schema.Number)
export const RoomIdSchema = KeyValueSchema("room-id", Schema.Number)
export const SubscriberSchema = KeyValueSchema("subscriber", Schema.Number)
export const TmiSentTsSchema = KeyValueSchema("tmi-sent-ts", Schema.Number)
export const TurboSchema = KeyValueSchema("turbo", Schema.Number)
export const UserIdSchema = KeyValueSchema("user-id", Schema.Number)
export const UserTypeSchema = KeyValueSchema("user-type", Schema.String)

const TagFieldsSchema = Schema.Union(
  DisplayNameSchema,
  BadgeInfoSchema,
  BadgesSchema,
  ColorSchema,
  BitsSchema,
  FirstMsgSchema,
  FlagsSchema,
  IdSchema,
  ModSchema,
  ReturningChatterSchema,
  RoomIdSchema,
  SubscriberSchema,
  TmiSentTsSchema,
  TurboSchema,
  UserIdSchema,
  UserTypeSchema,
  Schema.OptionFromNonEmptyTrimmedString
)

const TagsSchema = pipe(
  SkipPrefixSchema("@"),
  Schema.compose(Schema.split(";")),
  Schema.compose(Schema.Array(TagFieldsSchema)),
  Schema.brand("Tags")
)

const AddressChannelSchema = pipe(
  Schema.String,
  Schema.brand("AddressChannel")
  //
)

const MessageSchema = pipe(Schema.Trim, Schema.brand("Message")) // INFO: DONE

export const PrivateMessageSchema = pipe(
  Schema.split(" :"),
  Schema.compose(Schema.Tuple(TagsSchema, AddressChannelSchema, MessageSchema))
)

export type PrivateMessage = typeof PrivateMessageSchema.Type

const program = Effect.gen(function*() {
  const raw =
    `@badge-info=;badges=;bits=100;color=#008000;display-name=DexX3D;emotes=;first-msg=0;flags=;id=5e6e0233-fd47-447c-ad1b-b1c38eb80924;mod=0;returning-chatter=0;room-id=151368796;subscriber=0;tmi-sent-ts=1766087775776;turbo=0;user-id=611355802;user-type= :dexx3d!dexx3d@dexx3d.tmi.twitch.tv PRIVMSG #piratesoftware :Yarrcheer100\r\n`

  // TODO: Consider hashmap for tags
  const [tags, _addressChannel, _message] = yield* Schema.decodeUnknown(PrivateMessageSchema)(raw)
  const colorTag = yield* pipe(Array.filter(tags, Schema.is(ColorSchema)), Array.head)
  const timestampTag = yield* pipe(
    Array.filter(tags, Schema.is(TmiSentTsSchema)),
    Array.head
  )

  yield* Console.log(`\nTags: `, JSON.stringify(tags))
  yield* Console.log(`\nColor Tag: `, JSON.stringify(colorTag))
  yield* Console.log(`\nTimestamp Tag: `, JSON.stringify(timestampTag))
})

const final = program.pipe(Effect.catchTag("ParseError", (e) => Console.log("Failed to decode message:", e)))

Effect.runPromise(
  final
)
