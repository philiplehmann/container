# @riwi/cargo

Nx executors for Rust projects, running `cargo` in the project root (so the project's
`rust-toolchain.toml` picks the toolchain).

| executor  | runs                                                 |
| --------- | ---------------------------------------------------- |
| `install` | `cargo fetch`                                        |
| `build`   | `cargo build`                                        |
| `test`    | `cargo test`                                         |
| `lint`    | `cargo fmt --check`, then `cargo clippy -D warnings` |
| `format`  | `cargo fmt`                                          |
| `run`     | `cargo run`                                          |

All executors accept `toolchain`, `manifestPath` (default `{projectRoot}/Cargo.toml`), `package`,
`locked`, `frozen`, `offline`, `target`, `targetDir`, `args` and `env`. The compiling executors
(`build`, `test`, `lint`, `run`) also take `release`, `profile`, `features`, `allFeatures` and
`noDefaultFeatures`.

## Rust version check

`lint` first checks that the project uses the Rust version of the workspace: `rust` in `[tools]`
of the root `mise.toml` (a version string, `{ version = "…" }` or the first entry of a list), or else
in `.tool-versions`. Compared are `rust-version` in `Cargo.toml`, the channel of a
`rust-toolchain(.toml)`, every `FROM rust:<version>` image in the project's `Dockerfile` and the
`rustc` that is actually active. It fails listing every mismatch; turn it off with
`"checkRustVersion": false`. Without a `rust` entry nothing is checked.

```json
{
  "lint": { "executor": "@riwi/cargo:lint" },
  "test": { "executor": "@riwi/cargo:test", "options": { "locked": true } },
  "build": { "executor": "@riwi/cargo:build", "options": { "release": true, "locked": true } }
}
```

## Running unit tests

Run `nx test cargo` to execute the unit tests via [Bun test](https://bun.com/docs/test).
