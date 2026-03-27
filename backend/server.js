const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");
const cors = require("cors");
require("dotenv").config();

const dns = require("dns");
dns.setDefaultResultOrder("ipv4first");

const app = express();
app.use(express.json());
app.use(cors());

// ------------------ DB ------------------
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB Connected"))
    .catch(err => console.log(err));

// ------------------ SCHEMA ------------------
const userSchema = new mongoose.Schema({
    username: String,
    password: String // bcrypt hash
});

const User = mongoose.model("User", userSchema);

// Stores
const challenges = {};
const otpStore = {};

// ------------------ REGISTER ------------------
app.post("/register", async (req, res) => {
    const { username, password } = req.body;

    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "User exists" });

    const hashed = await bcrypt.hash(password, 10);
    await User.create({ username, password: hashed });

    res.json({ message: "User registered" });
});

// ------------------ LOGIN (SEND CHALLENGE) ------------------
app.post("/login", async (req, res) => {
    const { username } = req.body;

    const user = await User.findOne({ username });
    if (!user) return res.status(404).json({ error: "User not found" });

    const challenge = uuidv4();

    challenges[username] = {
        challenge,
        createdAt: Date.now()
    };

    res.json({ challenge });
});

// ------------------ VERIFY CHALLENGE ------------------
app.post("/verify-challenge", async (req, res) => {
    const { username, response, password } = req.body;

    const user = await User.findOne({ username });
    const entry = challenges[username];

    if (!entry) {
        return res.status(400).json({ error: "Replay attack detected" });
    }

    const { challenge, createdAt } = entry;

    // Optional: expiry (important for marks)
    if (Date.now() - createdAt > 2 * 60 * 1000) {
        delete challenges[username];
        return res.status(400).json({ error: "Challenge expired" });
    }

    // Step 1: verify password using bcrypt
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
        delete challenges[username];
        return res.status(401).json({ error: "Invalid credentials" });
    }

    // Step 2: compute expected response
    const expected = crypto
        .createHash("sha256")
        .update(password + challenge)
        .digest("hex");
    
    // Prevent replay attack
    delete challenges[username];

    if (response !== expected) {
        return res.status(401).json({ error: "Invalid challenge response" });
    }

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000);
    otpStore[username] = {
        otp,
        expires: Date.now() + 2 * 60 * 1000
    };

    console.log(`OTP for ${username}: ${otp}`);

    res.json({ message: "OTP sent" });
});

// ------------------ VERIFY OTP ------------------
app.post("/verify-otp", (req, res) => {
    const { username, otp } = req.body;

    const entry = otpStore[username];

    if (!entry || entry.otp != otp) {
        return res.status(401).json({ error: "Invalid OTP" });
    }

    if (Date.now() > entry.expires) {
        delete otpStore[username];
        return res.status(400).json({ error: "OTP expired" });
    }

    delete otpStore[username];

    const token = jwt.sign({ username }, process.env.JWT_SECRET, {
        expiresIn: "1h"
    });

    res.json({ token });
});

// ------------------ PROTECTED ------------------
app.get("/dashboard", (req, res) => {
    const token = req.headers.authorization?.split(" ")[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        res.json({ message: "Welcome " + decoded.username });
    } catch {
        res.status(401).json({ error: "Unauthorized" });
    }
});

app.listen(5000, () => console.log("Server running on port 5000"));