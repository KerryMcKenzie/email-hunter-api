// Email Hunter – Express server + Hunter.io proxy
// Keeps the Hunter API key on the server so it never reaches the browser.

require("dotenv").config({ quiet: true })
const path = require("path")
const express = require("express")
const rateLimit = require("express-rate-limit")

const PORT = process.env.PORT || 3000
const SERVER_KEY = (process.env.HUNTER_API_KEY || "").trim()
const REQUIRE_USER_KEY = process.env.REQUIRE_USER_KEY === "true"
const HUNTER_BASE = "https://api.hunter.io/v2"

if (!REQUIRE_USER_KEY && !SERVER_KEY) {
    console.error(
        "Missing HUNTER_API_KEY. Copy .env.example to .env and add your key " +
        "(or set REQUIRE_USER_KEY=true so visitors supply their own)."
    )
    process.exit(1)
}

const app = express()
app.use(express.static(path.join(__dirname, "public")))

// Failsafe: limit how fast any one IP can spend API credits
app.use(
    "/api",
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 20,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        handler: (req, res) =>
            res.status(429).json({ errors: [{ details: "Too many requests, try again later." }] })
    })
)

function sendError(res, status, details) {
    res.status(status).json({ errors: [{ details }] })
}

// Pick which key to use: the visitor's (header) first, then the server's (unless public mode)
function resolveKey(req) {
    const userKey = (req.get("X-Hunter-Key") || "").trim()
    if (userKey) return userKey
    if (REQUIRE_USER_KEY) return null
    return SERVER_KEY
}

async function proxyHunter(endpoint, params, req, res) {
    const apiKey = resolveKey(req)
    if (!apiKey) return sendError(res, 401, "Enter your Hunter API key to use this app.")

    const url = `${HUNTER_BASE}/${endpoint}?${new URLSearchParams({ ...params, api_key: apiKey })}`
    try {
        const hunterRes = await fetch(url)
        const json = await hunterRes.json()
        res.status(hunterRes.status).json(json)
    } catch (err) {
        console.error(`Hunter ${endpoint} request failed:`, err.message)
        sendError(res, 502, "Could not reach Hunter.io. Please try again.")
    }
}

app.get("/api/config", (req, res) => {
    res.json({ requireUserKey: REQUIRE_USER_KEY, hasServerKey: Boolean(SERVER_KEY) })
})

app.get("/api/domain-search", (req, res) => {
    const company = String(req.query.company || "").trim()
    if (!company) return sendError(res, 400, "Please enter a company name.")
    proxyHunter("domain-search", { company, limit: 10 }, req, res)
})

app.get("/api/email-finder", (req, res) => {
    const domain = String(req.query.domain || "").trim()
    const first_name = String(req.query.first_name || "").trim()
    const last_name = String(req.query.last_name || "").trim()
    if (!domain || !first_name || !last_name) {
        return sendError(res, 400, "Please enter a domain, first name and last name.")
    }
    proxyHunter("email-finder", { domain, first_name, last_name }, req, res)
})

app.get("/api/email-verifier", (req, res) => {
    const email = String(req.query.email || "").trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendError(res, 400, "Please enter a valid email address.")
    }
    proxyHunter("email-verifier", { email }, req, res)
})

app.use("/api", (req, res) => sendError(res, 404, "Unknown API endpoint."))

app.listen(PORT, () => {
    const mode = REQUIRE_USER_KEY ? "public (visitors use their own key)" : "private (server key)"
    console.log(`Email Hunter running at http://localhost:${PORT} – mode: ${mode}`)
})
