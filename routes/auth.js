import express from "express";
import bcrypt from "bcrypt";
import passport from "passport";

const router = express.Router();
const saltRounds = 10;

function normalizeEmail(email) {
    return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function establishAccountSession(req, accountId) {
    req.session.accountId = accountId;
    delete req.session.currentUserId;
}

// Login page
router.get("/login", (req, res) => {
    if (req.session.accountId) {
        res.redirect('/dashboard');
    } else {
        res.render("login.ejs");
    }
});

// Signup page
router.get("/signup", (req, res) => {
    if (req.session.accountId) {
        res.redirect('/dashboard');
    } else {
        res.render("signup.ejs");
    }
});

// Handle login
router.post("/login", async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) {
        return res.render("login.ejs", { error: "Email and password are required" });
    }

    try {
        const result = await req.db.query("SELECT * FROM accounts WHERE LOWER(email) = $1", [email]);

        if (result.rows.length === 0) {
            return res.render("login.ejs", { error: "Invalid email or password" });
        }

        const account = result.rows[0];
        if (!account.password) {
            return res.render("login.ejs", { error: "This account uses Google sign-in. Please continue with Google." });
        }

        const valid = await bcrypt.compare(password, account.password);
        if (!valid) {
            return res.render("login.ejs", { error: "Invalid email or password" });
        }

        establishAccountSession(req, account.id);
        return res.redirect('/dashboard');
    } catch (err) {
        console.log(err);
        return res.render("login.ejs", { error: "An error occurred. Please try again." });
    }
});

// Handle signup
router.post("/signup", async (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const confirmPassword = typeof req.body.confirmPassword === "string" ? req.body.confirmPassword : "";

    if (!name || !email || !password || !confirmPassword) {
        return res.render("signup.ejs", { error: "All fields are required" });
    }

    if (password.length < 6) {
        return res.render("signup.ejs", { error: "Password must be at least 6 characters long" });
    }

    if (password !== confirmPassword) {
        return res.render("signup.ejs", { error: "Passwords do not match" });
    }

    try {
        // Check if email already exists
        const checkResult = await req.db.query("SELECT id FROM accounts WHERE LOWER(email) = $1", [email]);

        if (checkResult.rows.length > 0) {
            return res.render("signup.ejs", { error: "Email already registered" });
        }

        // Hash password and create account
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const result = await req.db.query(
            "INSERT INTO accounts (name, email, password, auth_provider) VALUES ($1, $2, $3, 'local') RETURNING *",
            [name, email, hashedPassword]
        );

        const account = result.rows[0];
        establishAccountSession(req, account.id);
        return res.redirect('/dashboard');
    } catch (err) {
        console.log(err);
        return res.render("signup.ejs", { error: "An error occurred. Please try again." });
    }
});

// Google OAuth Routes
router.get("/auth/google",
    passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get("/auth/google/callback",
    passport.authenticate("google", { failureRedirect: "/login" }),
    (req, res) => {
        establishAccountSession(req, req.user.id);
        res.redirect("/dashboard");
    }
);

// Logout
router.get("/logout", (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.log(err);
        }
        res.redirect('/');
    });
});

export default router;
