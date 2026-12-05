# Signal · Service usage

Signal is a React and TypeScript dashboard for the FastAPI service in `../backend`. It shows request volume, weighted error rate, and valid cost for the current filters. Select a service to compare two periods and explore its daily trends.

## Run locally

Clone the whole repository into any local directory. Keep `backend/` and `frontend/` side by side at the checkout root.

```text
<checkout>/
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── service-usage.json
│   └── .venv/            # Created locally during setup
└── frontend/
    ├── package.json
    └── scripts/dev.mjs
```

FastAPI loads `backend/service-usage.json`. If the dataset is missing from the checkout, place the [assignment dataset](https://hiring.safeai.global/datasets/service-usage.json) there before starting the app.

Use Python 3.10+ and Node.js 22.12+ (Node.js 20.19+ also works on the 20.x release line). From the **checkout root**, install the dependencies and run the dashboard on macOS or Linux:

```sh
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run dev
```

On Windows, use `py -3 -m venv backend/.venv` and `backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt` for the first two commands. The npm commands are the same.

Open the local URL Vite prints. After setup, `npm --prefix frontend run dev` from the checkout root starts both servers. You can also run `npm run dev` from `frontend/`.

The launcher resolves `backend/` relative to `scripts/dev.mjs`. It prefers `DASHBOARD_PYTHON` if set, then the local `backend/.venv/`, then `python3` on macOS/Linux or `python` on Windows. The chosen Python must have the dependencies in `backend/requirements.txt` installed. The API defaults to port 8000, and `DASHBOARD_API_PORT` can override it. No `.env` file is needed.

If FastAPI is already running, use `npm run dev:ui` from `frontend`. `npm run build` checks types and produces the static client in `dist/`. Serve `/api` from FastAPI on the same origin when deploying that client.

## End-to-end tests

After installing the frontend and backend dependencies above, run these commands from `frontend/`. Install Chromium once per Playwright version.

```sh
npx playwright install chromium
npm run test
```

The two tests use the assignment dataset. Playwright starts Vite on port 5179 and FastAPI on port 8019 and stops the servers it starts. Local runs can also reuse a dashboard already serving the test URL, including one started by the Playwright editor extension.

## Reading the metrics

- The dataset quality panel lists records the API deduplicated or excluded, as well as missing latency and invalid cost. A dash represents an unavailable value.
- Daily error rates divide total errors by total requests for that service and day. The latency chart leaves gaps for missing observations or days with multiple regional p95 values, since separate percentiles cannot be combined into a service-wide p95.
- Under Service trends, choose baseline and comparison dates anywhere in the dataset. Both ranges include their endpoints. The comparison reports the change in weighted error rate in percentage points and the change in average observed daily p95 in milliseconds.

With more time, I would add a linked date cursor to the two charts so an operator can compare error rate and latency for the same day in one gesture.
