# Custom n8n Integration Node (HTTP Transform)

A custom-built n8n node designed to seamlessly fetch data from any external API, transform the payload, and inject it cleanly into your automation workflows.

✔ Saves hours of manual coding by providing a no-code visual interface for complex API integrations
✔ Prevents workflow failures by structuring and sanitizing messy third-party JSON data instantly
✔ Plug-and-play architecture perfectly integrates into any existing n8n deployment

## Use Cases
- **Custom Integrations:** Connect legacy or proprietary APIs to your n8n workflows without writing intermediate scripts.
- **Data Transformation:** Standardize payloads from multiple different webhooks before injecting them into a central database.
- **Workflow Optimization:** Replace complex function nodes with a single, highly-optimized custom module.

---

## Tech Stack

- **TypeScript** — strict typing throughout
- **n8n node API** — INodeType, IExecuteFunctions, INodeProperties
- **Custom credentials** — API key via n8n credential store
- **Build system** — tsc with n8n-compatible output

---

## Installation

### Prerequisites
- Node.js 18+
- n8n installed (local or self-hosted)

### Setup

```bash
git clone https://github.com/bck-stack/custom-n8n-integration-node
cd custom-n8n-integration-node
npm install
npm run build
```

### Link to n8n

**Option A — Custom extensions folder:**
```bash
npm pack                               # creates n8n-nodes-http-transform-1.1.0.tgz
mkdir -p ~/.n8n/custom && cd ~/.n8n/custom
npm init -y && npm install /path/to/n8n-nodes-http-transform-1.1.0.tgz
```

**Option B — npm link (development):**
```bash
npm link
cd ~/.n8n
npm link n8n-nodes-http-transform
```

Restart n8n — the "HTTP Transform" node will appear in the node panel.

---

## Project Structure

```
custom-n8n-integration-node/
├── nodes/HttpTransform/
│   ├── HttpTransform.node.ts         # Node definition + execute()
│   ├── transform.ts                  # Pure transform helpers (unit-tested)
│   └── httpTransform.svg             # Node icon
├── credentials/
│   └── HttpTransformApi.credentials.ts  # Base URL + auth header, with "Test" support
├── scripts/copy-icons.mjs            # Copies icons into dist/ after tsc
├── test/                             # vitest: helpers + execute() with a mocked n8n context
├── package.json                      # n8n node manifest
└── tsconfig.json
```

---

## Node Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| Method | Options | GET / POST / PUT / PATCH / DELETE |
| URL | String | Full URL, or a path when the credential has a Base URL |
| Use Credentials | Boolean | Apply Base URL + auth header from the credential |
| Query Parameters | Fixed Collection | `?name=value` pairs |
| Request Headers | Fixed Collection | Extra request headers |
| Request Body (JSON) | JSON | Body for POST / PUT / PATCH / DELETE |
| Timeout (ms) | Number | Request timeout |
| Transform Mode | Options | None · Extract field · Filter array · Rename keys · Pick fields |
| Field Path | String | Where to read from: `data.items`, `items[0].id`, `items.-1` (last) |
| Filter | Field / Operator / Value | equals, not equals, contains, greater/less than, exists — nested fields allowed |
| Key Mappings | Fixed Collection | `from → to` renames (works on objects and arrays) |
| Fields to Keep | String | `id, name, address.city as city` |
| Split Array Into Items | Boolean | One n8n item per array element |
| Output Field Name | String | Key for the result when not splitting (default `result`) |

Errors are reported per item with n8n's error types; with **Continue On Fail** enabled the node outputs
`{ "error": "..." }` for the failing item and keeps going.

---

## Example

Response from `GET https://api.example.com/products`:

```json
{ "data": [
  { "id": 42, "name": "Widget Pro", "price": 29.99, "stock": { "available": true } },
  { "id": 43, "name": "Widget Lite", "price": 9.99, "stock": { "available": false } }
] }
```

Settings: *Filter array* · Field Path `data` · Field `stock.available` equals `true` · *Split Array Into Items* on:

```json
{ "id": 42, "name": "Widget Pro", "price": 29.99, "stock": { "available": true } }
```

---

## Development

```bash
npm run dev        # watch mode
npm run typecheck  # strict TypeScript check
npm test           # vitest
npm run build      # dist/ + icons
```

---

## Credential Setup in n8n

1. Open n8n → Credentials → **Create** → "HTTP Transform API"
2. Fill in **Base URL**, **Auth Header Name** (e.g. `Authorization` or `X-API-Key`) and **Auth Header Value**
3. Optional: set **Test Path** (e.g. `/me`) and click **Test** — n8n calls it with your header
4. In the node, enable **Use Credentials** and select the credential

---

## Example Workflow Use Case

```
[Schedule Trigger] → [HTTP Transform] → [Set] → [Google Sheets]
```
Fetch product data every hour, rename fields to match your sheet columns, append rows automatically.

---

## License

MIT

## Screenshot

![Preview](screenshots/preview.png)

