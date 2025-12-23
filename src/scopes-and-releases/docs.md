There is a point to be made that you can read effect code and figure out all the things in the process

1. Scopes
- acquireRelease
```typescript
  core.uninterruptible(
    core.tap(acquire, (a) => addFinalizer((exit) => release(a, exit)))
  ))
```

- addFinalizer
- used in:
    - withSpan
    - withRuntimeFlagsScoped
    - span
```typescript
```

2. Mapping data structures

- transposeMapOption
```
export const transposeMapOption = dual<
  <A, B, E = never, R = never>(
    f: (self: A) => Effect<B, E, R>
  ) => (self: Option.Option<A>) => Effect<Option.Option<B>, E, R>,
  <A, B, E = never, R = never>(
    self: Option.Option<A>,
    f: (self: A) => Effect<B, E, R>
  ) => Effect<Option.Option<B>, E, R>
>(2, (self, f) => option_.isNone(self) ? succeedNone : map(f(self.value), option_.some))
```

- takes `Option<A>` and
- function that creates the effect: `(arg: A) => Effect<B, E, R>`
- and returns `Effect<Option<B>, E, R>`

so we've mapped over the value inside the option creating a new option, but because the function can fail or have effects the whole thing is wrapped in an effect

and it is composed of many other helpers (aka source code)
- `dual` - the function can be piped or called directly
- `map`
  - takes `Effect<A, E, R>`
  - and function `(arg: A) => B`
  - and creates `Effect<B, E, R>`
- `f` - take a value and return an effect

you could write it like:

```typescript
const myEffect = transposeMapOption(myOption, (a) => doSomethingEffectful(a))
// OR
const myEffect = myOption.pipe(transposeMapOption(doSomethingEffectful))
```

or:
```typescript
const option = Option.some(5)
const mappedOver = Option.isSome(option)
  ? Effect.map(doSomethingEffectful(option.value), Option.some)
  : Effect.succeed(Option.none)
```

where the second
--- 

- transposeOption

```
export const transposeOption = <A = never, E = never, R = never>(
  self: Option.Option<Effect<A, E, R>>
): Effect<Option.Option<A>, E, R> => {
  return option_.isNone(self) ? succeedNone : map(self.value, option_.some)
}
```
