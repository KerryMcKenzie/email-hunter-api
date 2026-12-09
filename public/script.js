// Email Hunter – front end
// All Hunter.io calls go through our own server (/api/*), which adds the API key.

const KEY_STORAGE = "hunterApiKey"

const keyCard = document.getElementById("key-card")
const keyForm = document.getElementById("key-form")
const keyInput = document.getElementById("api-key")
const keyStatus = document.getElementById("key-status")
const clearKeyBtn = document.getElementById("clear-key")

const domainForm = document.getElementById("domain-form")
const companyInput = document.getElementById("company-name")
const domainBtn = document.getElementById("domain-btn")
const domainResult = document.getElementById("domain-result")

const finderForm = document.getElementById("finder-form")
const domainInput = document.getElementById("domain")
const firstNameInput = document.getElementById("first-name")
const lastNameInput = document.getElementById("last-name")
const finderBtn = document.getElementById("finder-btn")
const finderResult = document.getElementById("finder-result")

const verifyForm = document.getElementById("verify-form")
const verifyInput = document.getElementById("verify-email")
const verifyBtn = document.getElementById("verify-btn")
const verifyResult = document.getElementById("verify-result")

const message = document.getElementById("message")

// Only show sample emails Hunter is at least this confident about
const MIN_CONFIDENCE = 75

// ---------- Helpers ----------

function getUserKey() {
    return sessionStorage.getItem(KEY_STORAGE) || ""
}

function showMessage(text, isError = false) {
    message.textContent = text
    message.classList.toggle("error", isError)
}

function setLoading(button, isLoading, label) {
    button.disabled = isLoading
    button.classList.toggle("loading", isLoading)
    button.textContent = isLoading ? "Searching…" : label
}

function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined && text !== null) node.textContent = text
    return node
}

async function api(path, params) {
    const headers = {}
    const userKey = getUserKey()
    if (userKey) headers["X-Hunter-Key"] = userKey

    const res = await fetch(`/api/${path}?${new URLSearchParams(params)}`, { headers })
    let json = {}
    try {
        json = await res.json()
    } catch {
        // non-JSON response, handled below
    }
    if (!res.ok) {
        throw new Error(json.errors?.[0]?.details || `Request failed (${res.status})`)
    }
    return json.data
}

// "{first}.{last}" + "stripe.com" -> "jane.doe@stripe.com"
function patternExample(pattern, domain) {
    const example = pattern
        .replaceAll("{first}", "jane")
        .replaceAll("{last}", "doe")
        .replaceAll("{f}", "j")
        .replaceAll("{l}", "d")
    return `${example}@${domain}`
}

function updateFinderButton() {
    finderBtn.disabled = domainInput.value.trim() === ""
}

// ---------- API key card ----------

async function initKeyCard() {
    keyInput.value = getUserKey()
    try {
        const res = await fetch("/api/config")
        const config = await res.json()
        if (config.requireUserKey || !config.hasServerKey) {
            keyCard.hidden = false
            if (!getUserKey()) keyStatus.textContent = "No key saved yet."
        }
    } catch {
        showMessage("Could not reach the server. Is it running (npm start)?", true)
    }
}

keyForm.addEventListener("submit", e => {
    e.preventDefault()
    const key = keyInput.value.trim()
    if (!key) {
        keyStatus.textContent = "Please paste a key first."
        return
    }
    sessionStorage.setItem(KEY_STORAGE, key)
    keyStatus.textContent = "Key saved for this tab."
})

clearKeyBtn.addEventListener("click", () => {
    sessionStorage.removeItem(KEY_STORAGE)
    keyInput.value = ""
    keyStatus.textContent = "Key cleared."
})

// ---------- Step 1: Domain Search ----------

function renderDomain(data) {
    domainResult.replaceChildren()

    domainResult.append(el("h3", "result-title", data.organization || data.domain))
    domainResult.append(el("p", "result-line", `Domain: ${data.domain}`))

    const patternLine = el("p", "result-line", "Email format: ")
    if (data.pattern) {
        patternLine.append(el("span", "badge pattern", `${data.pattern}@${data.domain}`))
        patternLine.append(` e.g. ${patternExample(data.pattern, data.domain)}`)
    } else {
        patternLine.append("not detected")
    }
    domainResult.append(patternLine)

    const allEmails = data.emails || []
    const emails = allEmails.filter(person => (Number(person.confidence) || 0) >= MIN_CONFIDENCE)
    if (allEmails.length && !emails.length) {
        domainResult.append(
            el("p", "hint", `No sample emails with ${MIN_CONFIDENCE}%+ confidence (${allEmails.length} lower-confidence hidden).`)
        )
    }
    if (emails.length) {
        const hidden = allEmails.length - emails.length
        domainResult.append(
            el(
                "p",
                "result-line",
                `Sample emails with ${MIN_CONFIDENCE}%+ confidence (click one to fill step 2)` +
                    (hidden ? `, ${hidden} lower-confidence hidden:` : ":")
            )
        )
        const list = el("ul", "sample-list")
        for (const person of emails) {
            const item = document.createElement("li")
            const btn = el("button")
            btn.type = "button"
            btn.append(el("strong", null, person.value))
            const name = [person.first_name, person.last_name].filter(Boolean).join(" ")
            const meta = [name, person.position, person.confidence ? `${person.confidence}% confidence` : ""]
                .filter(Boolean)
                .join(" · ")
            if (meta) btn.append(el("span", "sample-meta", meta))
            btn.addEventListener("click", () => {
                firstNameInput.value = person.first_name || ""
                lastNameInput.value = person.last_name || ""
                firstNameInput.focus()
            })
            item.append(btn)
            list.append(item)
        }
        domainResult.append(list)
    }
}

domainForm.addEventListener("submit", async e => {
    e.preventDefault()
    const company = companyInput.value.trim()
    if (!company) return

    domainResult.replaceChildren()
    setLoading(domainBtn, true, "Search")
    showMessage(`Searching for ${company}…`)
    try {
        const data = await api("domain-search", { company })
        if (!data || !data.domain) {
            showMessage("No domain found for that company.", true)
            return
        }
        renderDomain(data)
        domainInput.value = data.domain
        updateFinderButton()
        showMessage(`Found ${data.domain}. Now find an employee in step 2.`)
    } catch (err) {
        showMessage(err.message, true)
    } finally {
        setLoading(domainBtn, false, "Search")
    }
})

// ---------- Step 2: Email Finder ----------

function renderFinder(data) {
    finderResult.replaceChildren()

    const name = [data.first_name, data.last_name].filter(Boolean).join(" ")
    if (name) finderResult.append(el("h3", "result-title", name))
    if (data.position) finderResult.append(el("p", "result-line", data.position))

    const row = el("div", "email-row")
    row.append(el("span", "email", data.email))
    const copyBtn = el("button", "btn btn-secondary btn-small", "Copy")
    copyBtn.type = "button"
    copyBtn.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(data.email)
            copyBtn.textContent = "Copied!"
        } catch {
            copyBtn.textContent = "Copy failed"
        }
        setTimeout(() => (copyBtn.textContent = "Copy"), 1500)
    })
    row.append(copyBtn)
    const verifyNextBtn = el("button", "btn btn-small", "Verify in step 3")
    verifyNextBtn.type = "button"
    verifyNextBtn.addEventListener("click", () => {
        verifyInput.value = data.email
        verifyResult.replaceChildren()
        document.getElementById("verify-card").scrollIntoView({ behavior: "smooth" })
        verifyBtn.focus()
    })
    row.append(verifyNextBtn)
    finderResult.append(row)

    const score = Number(data.score) || 0
    const scoreRow = el("div", "score")
    scoreRow.append(el("span", null, "Confidence:"))
    const bar = el("div", "score-bar")
    const fill = el("div", "score-fill")
    fill.style.width = `${Math.min(score, 100)}%`
    bar.append(fill)
    scoreRow.append(bar)
    scoreRow.append(el("strong", null, `${score}%`))
    finderResult.append(scoreRow)

    const status = data.verification?.status || "unknown"
    const statusLine = el("p", "result-line", "Verification: ")
    statusLine.append(el("span", `badge ${status}`, status.replace("_", " ")))
    finderResult.append(statusLine)
}

domainInput.addEventListener("input", updateFinderButton)

finderForm.addEventListener("submit", async e => {
    e.preventDefault()
    const domain = domainInput.value.trim()
    const first_name = firstNameInput.value.trim()
    const last_name = lastNameInput.value.trim()
    if (!domain || !first_name || !last_name) {
        showMessage("Please enter a domain, first name and last name.", true)
        return
    }

    finderResult.replaceChildren()
    setLoading(finderBtn, true, "Find email")
    showMessage(`Looking up ${first_name} ${last_name} at ${domain}…`)
    try {
        const data = await api("email-finder", { domain, first_name, last_name })
        if (!data || !data.email) {
            showMessage("No email found for that person.", true)
            return
        }
        renderFinder(data)
        showMessage("Email found.")
    } catch (err) {
        showMessage(err.message, true)
    } finally {
        setLoading(finderBtn, false, "Find email")
        updateFinderButton()
    }
})

// ---------- Step 3: Email Verifier ----------

const STATUS_TEXT = {
    valid: "Valid: safe to send",
    invalid: "Invalid: will bounce",
    accept_all: "Accept-all: domain accepts every address, can't confirm this one",
    webmail: "Webmail: personal provider (e.g. Gmail)",
    disposable: "Disposable: temporary address",
    unknown: "Unknown: the mail server didn't give a clear answer"
}

const CHECKS = [
    ["regexp", "Valid format"],
    ["gibberish", "Looks like gibberish", true],
    ["disposable", "Disposable address", true],
    ["webmail", "Webmail provider"],
    ["mx_records", "MX records found"],
    ["smtp_server", "Mail server reachable"],
    ["smtp_check", "Mailbox accepts mail"],
    ["accept_all", "Accept-all domain", true],
    ["block", "Server blocked the check", true]
]

function renderVerifier(data) {
    verifyResult.replaceChildren()

    const row = el("div", "email-row")
    row.append(el("span", "email", data.email))
    const status = data.status || "unknown"
    row.append(el("span", `badge ${status}`, status.replace("_", " ")))
    verifyResult.append(row)

    verifyResult.append(el("p", "result-line", STATUS_TEXT[status] || status))

    const score = Number(data.score) || 0
    const scoreRow = el("div", "score")
    scoreRow.append(el("span", null, "Score:"))
    const bar = el("div", "score-bar")
    const fill = el("div", "score-fill")
    fill.style.width = `${Math.min(score, 100)}%`
    bar.append(fill)
    scoreRow.append(bar)
    scoreRow.append(el("strong", null, `${score}%`))
    verifyResult.append(scoreRow)

    const list = el("ul", "checks")
    for (const [field, label, badWhenTrue] of CHECKS) {
        const value = data[field]
        if (value === undefined || value === null) continue
        const passed = badWhenTrue ? !value : Boolean(value)
        const item = el("li", passed ? "check pass" : "check fail")
        item.append(el("span", "check-icon", passed ? "✓" : "✗"))
        item.append(` ${label}: ${value ? "yes" : "no"}`)
        list.append(item)
    }
    if (list.children.length) verifyResult.append(list)
}

verifyForm.addEventListener("submit", async e => {
    e.preventDefault()
    const email = verifyInput.value.trim()
    if (!email) return

    verifyResult.replaceChildren()
    setLoading(verifyBtn, true, "Verify email")
    showMessage(`Verifying ${email}…`)
    try {
        const data = await api("email-verifier", { email })
        if (!data || !data.status) {
            // Hunter returns 202 when verification is still running on their side
            showMessage("Verification is still in progress. Try again in a few seconds.", true)
            return
        }
        renderVerifier(data)
        showMessage("Verification complete.")
    } catch (err) {
        showMessage(err.message, true)
    } finally {
        setLoading(verifyBtn, false, "Verify email")
    }
})

initKeyCard()
updateFinderButton()
