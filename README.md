# Container

Monorepo containing multiple images for wrapped binaries or custom builds

Overview of the images (office documents & PDF, Nx cache server, dev mail): https://philiplehmann.github.io/container/

## Helm charts

Every image has a Helm chart in [charts/](charts/), published to GitHub Pages as a chart repository: https://philiplehmann.github.io/container/helm/

```bash
helm repo add philiplehmann https://philiplehmann.github.io/container/charts
helm install office-pdf philiplehmann/office-pdf
```

The same charts are pushed to `oci://ghcr.io/philiplehmann/charts/<chart>` (`helm install office-pdf oci://ghcr.io/philiplehmann/charts/office-pdf`).

The charts share their templates through the `container-common` library chart. `bun nx run charts:helm-lint` lints them. `bun nx run charts:helm-package` downloads the published repository and packages the charts into `dist/charts`:

- `appVersion` is each chart's image version (from `apps/<app>/.env.docker`), so Renovate bumps reach the charts.
- A chart whose content or image version differs from its latest published version gets the next patch version; unchanged charts are not republished. The `version` in `Chart.yaml` is the minimum, bump major or minor there by hand.
- Every published version is kept in the index. New versions are listed in `dist/charts-new.txt` and pushed with `bun nx run charts:helm-push`.

The Pages workflow runs this after CI on `main` has pushed the images, then pushes the new versions to ghcr.io and deploys the site.

## Wrapper Apps

### poppler wrapper

- [doc](https://github.com/philiplehmann/container/blob/main/apps/poppler/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/poppler-server)

```bash
bun nx docker-run poppler
```

### tesseract wrapper

- [doc](https://github.com/philiplehmann/container/blob/main/apps/tesseract/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/tesseract)

```bash
bun nx docker-run tesseract
```

### unoserver wrapper

- [doc](https://github.com/philiplehmann/container/blob/main/apps/unoserver/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/unoserver)

```bash
bun nx docker-run unoserver
```

### puppeteer wrapper

- [doc](https://github.com/philiplehmann/container/blob/main/apps/puppeteer/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/puppeteer)

```bash
bun nx docker-run puppeteer
```

### pdftk wrapper

- [doc](https://github.com/philiplehmann/container/blob/main/apps/pdftk/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/pdftk)

```bash
bun nx docker-run pdftk
```

### office-pdf (Rust)

Office documents (text, presentations, spreadsheets) to PDF and images with ArtCraft WordCraft, DeckCraft and GridCraft, plus the PDF tools of poppler and pdftk (text, images, compress, encrypt, forms, split, merge, rotate, stamp), in one Rust binary without LibreOffice, poppler or a JVM. The unoserver, poppler and pdftk endpoints under `/v1`.

- [doc](https://github.com/philiplehmann/container/blob/main/apps/office-pdf/README.md)

```bash
bun nx docker-run office-pdf
```

### atlas (Rust)

GeoIP HTTP server using MaxMind databases with automatic database updates. Fork of [alisinabh/atlas](https://github.com/alisinabh/atlas), imported with its history.

- [doc](https://github.com/philiplehmann/container/blob/main/apps/atlas/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/atlas)

```bash
bun nx docker-run atlas
```

## Mailboxes Apps

### MailCatcher (Ruby)

- [doc](https://github.com/philiplehmann/container/blob/main/apps/mailcatcher/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/mailcatcher)

```bash
bun nx docker-run mailcatcher
```

### MailDev (Node)

- [doc](https://github.com/philiplehmann/container/blob/main/apps/maildev/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/maildev)

```bash
bun nx docker-run maildev
```

### MailHog (Go)

- [doc](https://github.com/philiplehmann/container/blob/main/apps/mailhog/README.md)
- [docker](https://hub.docker.com/r/philiplehmann/mailhog)

```bash
bun nx docker-run mailhog
```

## Lint

```
bun nx run-many --target lint
```

## Test

```
bun nx run-many --target test
```

## Generate code

generate a new application, generates are not very configured and project/testing/linting has to be ajusted afterwards in the project.json

```
bun nx g @nx/node:application name
```

generate a new library, generates are not very configured and project/testing/linting has to be ajusted afterwards in the project.json

```
bun nx g @nx/node:library libs/new/name
```

If you happen to use Nx plugins, you can leverage code generators that might come with it.

Run `nx list` to get a list of available plugins and whether they have generators. Then run `nx list <plugin-name>` to see what generators are available.

Learn more about [Nx generators on the docs](https://nx.dev/plugin-features/use-code-generators).
