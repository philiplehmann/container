# Atlas

Fork of [alisinabh/atlas](https://github.com/alisinabh/atlas), imported with its history. Image:
[`philiplehmann/atlas`](https://hub.docker.com/r/philiplehmann/atlas) (amd64, arm64).

Atlas is a geoip HTTP service built in Rust, designed to simplify IP GeoLocation by automatically
managing MaxMind databases. It ensures that users have up-to-date IP data without the hassle of
manual downloads and updates. This tool is perfect for services who need reliable and fast
IP GeoLocation lookup in their applications using a very simple HTTP API.

Learn more about Atlas in [**my blog post here**](https://hackernoon.com/ip-geo-location-local-database-vs-remote-apifinding-the-middle-ground-with-atlas).

## Features

- Automatic Database Updates: Automatically downloads and updates MaxMind's GeoIP databases.
- Dead-simple HTTP API: Atlas has a very simple HTTP API that users can use and query IP Data.
- Efficient and Low Memory Footprint: Built with Rust for safety and performance also to minimize memory footprint during database updates and normal operations.
- Configurable: Allows users to select which edition of the MaxMind databases they want to use (e.g., GeoLite2, GeoIP2, Enterprise, ISP).

## Running Atlas

To run Atlas, you can choose one of the methods below.

### Using Docker (Recommended)

The image downloads the latest MaxMind DB on startup if `DB_PATH` holds none:

```
docker run -it --rm \
  -e "MAXMIND_ACCOUNT_ID={account id here}" \
  -e "MAXMIND_LICENSE_KEY={license_key_here}" \
  -v atlas-db:/opt/atlas/db \
  -p 8080:8080 \
  philiplehmann/atlas
```

The image runs as uid/gid 1000 on distroless (no shell). Databases are stored in `/opt/atlas/db`;
mount a volume there to avoid downloading a new DB on every restart. The Docker
`HEALTHCHECK` runs `atlas healthcheck`, which queries `GET /health` on `PORT` (default 8080) and exits
`0` (healthy) or `1`. The Helm chart is in
[charts/atlas](../../charts/atlas/README.md).

For more configuration variables, visit [Configuration](#configuration) section.

### Development

From the workspace root:

```
bun nx build atlas          # cargo build --release
bun nx test atlas           # cargo tests (uses the MaxMind test databases in tests-data)
bun nx lint atlas           # rustfmt --check + clippy, Rust version check
bun nx serve atlas          # cargo run, databases in apps/atlas/db
bun nx docker-test atlas    # builds the image and runs e2e/*.spec.ts against it
bun nx docker-run atlas     # builds and runs the image on port 8080
```

## API Documentation

Atlas generates OpenApi 3.0 specifications for its APIs. `atlas spec` writes it to `openapi-spec.json`.

You can also enable the `/swagger-ui` endpoint locally or in your deployments by setting `SWAGGER_UI_ENABLED` to `true`.

## Configuration

Atlas uses OS environment variables for configuration. Here are the list of environment variables
that atlas looks into.

- `MAXMIND_ACCOUNT_ID`: Your Maxmind Account ID used to download the database. **Required** (Get GeoLite2 databses for free at https://dev.maxmind.com/geoip/geolite2-free-geolocation-data)
- `MAXMIND_LICENSE_KEY`: Your Maxmind license key used to download the database. **Required** (Generate a License Key from maxmind portal)
- `MAXMIND_DB_VARIANT`: (Also called Edition ID) The database edition to used. Default is `GeoLite2-City`.
- `MAXMIND_DB_DOWNLOAD_URL`: Database download URL (only change if your download URL differs). Default is `https://download.maxmind.com/geoip/databases/{VARIANT}/download?suffix=tar.gz`. `{VARIANT}` literal will be replaced by `MAXMIND_DB_VARIANT` value. Must use `https` (plain `http` is only allowed for `localhost`).

<!-- -->

- `DB_PATH`: Default path to save databases in. Default is `/opt/atlas/db`.
- `DB_UPDATE_INTERVAL_SECONDS`: How often to check for updates in seconds. Default is a day (86400s).
- `HOST`: Host to serve Atlas API on. Default is `0.0.0.0`.
- `PORT`: Port number to serve Atlas API on. Default is `8080`.
- `SWAGGER_UI_ENABLED`: If set to `true` swagger UI will be served on `http://{HOST}:{PORT}/swagger-ui` endpoint. Default is `false`.

## License

[Apache License 2.0](LICENSE)
