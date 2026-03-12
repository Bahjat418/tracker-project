const express = require("express")
const UAParser = require("ua-parser-js")
const axios = require("axios")
const fs = require("fs")
const path = require("path")

const DASHBOARD_PASSWORD = "123456"

const app = express()
app.use(express.urlencoded({ extended: true }))
app.use(express.json())

const DATA_FILE = path.join(__dirname, "visitors.json")

let visits = []

if (fs.existsSync(DATA_FILE)) {
  try {
    visits = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"))
  } catch (error) {
    visits = []
  }
}

function saveVisits() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(visits, null, 2))
}

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"]
  if (forwarded) {
    return forwarded.split(",")[0].trim()
  }
  return req.socket.remoteAddress || "Unknown"
}

function isPrivateIp(ip) {
  if (!ip) return true
  return (
    ip === "::1" ||
    ip === "127.0.0.1" ||
    ip.startsWith("192.168.") ||
    ip.startsWith("10.") ||
    ip.startsWith("172.16.") ||
    ip.startsWith("172.17.") ||
    ip.startsWith("172.18.") ||
    ip.startsWith("172.19.") ||
    ip.startsWith("172.20.") ||
    ip.startsWith("172.21.") ||
    ip.startsWith("172.22.") ||
    ip.startsWith("172.23.") ||
    ip.startsWith("172.24.") ||
    ip.startsWith("172.25.") ||
    ip.startsWith("172.26.") ||
    ip.startsWith("172.27.") ||
    ip.startsWith("172.28.") ||
    ip.startsWith("172.29.") ||
    ip.startsWith("172.30.") ||
    ip.startsWith("172.31.")
  )
}

app.get("/", async (req, res) => {
  const ip = getClientIp(req)
  const userAgent = req.headers["user-agent"] || ""

  const parser = new UAParser(userAgent)
  const browser = parser.getBrowser()
  const os = parser.getOS()
  const device = parser.getDevice()

  const visitTime = new Date().toString()

  let country = "Unknown"
  let city = "Unknown"
  let lat = null
  let lon = null

  try {
    if (!isPrivateIp(ip)) {
      const response = await axios.get(`http://ip-api.com/json/${ip}`)
      country = response.data.country || "Unknown"
      city = response.data.city || "Unknown"
      lat = response.data.lat ?? null
      lon = response.data.lon ?? null
      console.log("Location API result:", response.data)
    }
  } catch (error) {
    console.log("Could not fetch location")
  }

  const visitorData = {
    id: Date.now().toString(),
    ip: ip,
    browser: browser.name || "Unknown",
    os: os.name || "Unknown",
    device: device.type || "PC",
    country: country,
    city: city,
    lat: lat,
    lon: lon,
    time: visitTime,
    email: ""
  }

  visits.push(visitorData)
  saveVisits()

  console.log("----- New Visit Saved -----")
  console.log(visitorData)

  res.send(`
    <html>
      <head>
        <title>Academic Cybersecurity Demo</title>
      </head>
      <body style="font-family: Arial; text-align: center; margin-top: 60px;">
        <h2>Academic Cybersecurity Demo</h2>
        <p>This page records basic visit metadata for an approved class project.</p>
        <form method="POST" action="/submit">
          <input type="hidden" name="id" value="${visitorData.id}">
          <input type="email" name="email" placeholder="Enter your email" required style="padding:10px; width:260px;">
          <br><br>
          <button type="submit" style="padding:10px 20px;">Submit</button>
        </form>
      </body>
    </html>
  `)
})

app.post("/submit", (req, res) => {
  const id = req.body.id
  const email = req.body.email

  const visitIndex = visits.findIndex(v => v.id === id)

  if (visitIndex !== -1) {
    visits[visitIndex].email = email
    saveVisits()

    console.log("----- Email Added -----")
    console.log(visits[visitIndex])
  }

  res.send(`
    <html>
      <head>
        <title>Thank You</title>
      </head>
      <body style="font-family: Arial; text-align: center; margin-top: 60px;">
        <h2>Thank you</h2>
        <p>Your email has been submitted successfully.</p>
      </body>
    </html>
  `)
})

app.get("/api/visits", (req, res) => {
  const password = req.query.password

  if (password !== DASHBOARD_PASSWORD) {
    return res.status(401).json({ error: "Unauthorized" })
  }

  res.json(visits)
})

app.get("/dashboard", (req, res) => {
  const password = req.query.password

  if (password !== DASHBOARD_PASSWORD) {
    return res.send(`
      <html>
        <head>
          <title>Dashboard Login</title>
        </head>
        <body style="font-family: Arial; text-align:center; margin-top:100px;">
          <h2>Dashboard Login</h2>
          <form method="GET" action="/dashboard">
            <input type="password" name="password" placeholder="Enter password" style="padding:10px;">
            <br><br>
            <button type="submit" style="padding:10px 20px;">Login</button>
          </form>
        </body>
      </html>
    `)
  }

  res.send(`
    <html>
      <head>
        <title>Dashboard</title>
        <link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>
      </head>
      <body style="font-family: Arial; margin: 20px; background:#f5f5f5;">
        <h1>Visitor Dashboard</h1>

        <div style="display:flex; gap:20px; margin-bottom:20px; flex-wrap:wrap;">
          <div style="background:white; padding:20px; border-radius:10px; min-width:200px;">
            <h3>Total Visitors</h3>
            <p id="totalVisitors">0</p>
          </div>

          <div style="background:white; padding:20px; border-radius:10px; min-width:200px;">
            <h3>Mobile Devices</h3>
            <p id="mobileCount">0</p>
          </div>

          <div style="background:white; padding:20px; border-radius:10px; min-width:200px;">
            <h3>PC Devices</h3>
            <p id="pcCount">0</p>
          </div>
        </div>

        <div style="background:white; padding:20px; border-radius:10px; margin-bottom:20px;">
          <h2>Map</h2>
          <div id="map" style="height:400px;"></div>
        </div>

        <div style="display:flex; gap:20px; flex-wrap:wrap;">
          <div style="background:white; padding:20px; border-radius:10px; flex:1; min-width:300px;">
            <h2>Device Statistics</h2>
            <ul id="deviceStats"></ul>
          </div>

          <div style="background:white; padding:20px; border-radius:10px; flex:1; min-width:300px;">
            <h2>Browser Statistics</h2>
            <ul id="browserStats"></ul>
          </div>
        </div>

        <div style="background:white; padding:20px; border-radius:10px; margin-top:20px;">
          <h2>Visitor Table</h2>
          <table border="1" cellpadding="10" cellspacing="0" width="100%" style="border-collapse:collapse; background:white;">
            <thead>
              <tr>
                <th>IP</th>
                <th>Device</th>
                <th>OS</th>
                <th>Browser</th>
                <th>Country</th>
                <th>City</th>
                <th>Email</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody id="visitorTable"></tbody>
          </table>
        </div>

        <script>
          async function loadDashboard() {
            const response = await fetch("/api/visits?password=${DASHBOARD_PASSWORD}")
            const data = await response.json()

            document.getElementById("totalVisitors").innerText = data.length

            let mobileCount = 0
            let pcCount = 0

            const deviceStats = {}
            const browserStats = {}

            data.forEach(visitor => {
              const deviceName = visitor.device || "PC"
              const browserName = visitor.browser || "Unknown"

              if (deviceName === "mobile" || deviceName === "tablet") {
                mobileCount++
              } else {
                pcCount++
              }

              deviceStats[deviceName] = (deviceStats[deviceName] || 0) + 1
              browserStats[browserName] = (browserStats[browserName] || 0) + 1
            })

            document.getElementById("mobileCount").innerText = mobileCount
            document.getElementById("pcCount").innerText = pcCount

            const deviceStatsList = document.getElementById("deviceStats")
            deviceStatsList.innerHTML = ""
            for (const key in deviceStats) {
              deviceStatsList.innerHTML += "<li>" + key + ": " + deviceStats[key] + "</li>"
            }

            const browserStatsList = document.getElementById("browserStats")
            browserStatsList.innerHTML = ""
            for (const key in browserStats) {
              browserStatsList.innerHTML += "<li>" + key + ": " + browserStats[key] + "</li>"
            }

            const table = document.getElementById("visitorTable")
            table.innerHTML = ""
            data.forEach(visitor => {
              table.innerHTML += \`
                <tr>
                  <td>\${visitor.ip}</td>
                  <td>\${visitor.device}</td>
                  <td>\${visitor.os}</td>
                  <td>\${visitor.browser}</td>
                  <td>\${visitor.country}</td>
                  <td>\${visitor.city}</td>
                  <td>\${visitor.email}</td>
                  <td>\${visitor.time}</td>
                </tr>
              \`
            })

            const map = L.map("map").setView([20, 0], 2)

            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
              maxZoom: 19,
              attribution: "© OpenStreetMap"
            }).addTo(map)

            data.forEach(visitor => {
              if (visitor.lat !== null && visitor.lon !== null) {
                L.marker([visitor.lat, visitor.lon]).addTo(map)
                  .bindPopup(
                    "IP: " + visitor.ip + "<br>" +
                    "Country: " + visitor.country + "<br>" +
                    "City: " + visitor.city + "<br>" +
                    "Device: " + visitor.device + "<br>" +
                    "Browser: " + visitor.browser
                  )
              }
            })
          }

          loadDashboard()
        </script>
      </body>
    </html>
  `)
})

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000")
})
