# helm executors

- `@riwi/helm:release` lints and packages a chart at the version of its app's image, read from the app's
  `docker-push` options like `@riwi/docker:build` does. Image version 1.2.3 and build 42
  (`GITHUB_RUN_NUMBER`) give the chart versions `1`, `1.2`, `1.2.3` and `1.2.3-42`; with `--push`
  each is pushed as the OCI tag of the same name. `appVersion` is the image version.
- `@riwi/helm:repo` builds a Helm HTTP repository as a mirror of that OCI registry, keeping every
  version already published.

Run `nx test helm` to execute the unit tests.
