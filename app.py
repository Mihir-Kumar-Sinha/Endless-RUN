from flask import Flask, render_template, request, redirect, session
from datetime import datetime
import os

app = Flask(__name__)
app.secret_key = "secret-key"

os.makedirs("logs", exist_ok=True)

def log(file, text):
    with open(file, "a") as f:
        f.write(text + "\n")

@app.route("/", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        name = request.form["name"]
        session["user"] = name

        log("logs/users.log",
            f"{datetime.now()} | LOGIN | {name}")

        return redirect("/game")

    return render_template("login.html")

@app.route("/game")
def game():
    if "user" not in session:
        return redirect("/")
    return render_template("game.html")

@app.route("/score", methods=["POST"])
def score():
    if "user" in session:
        log("logs/scores.log",
            f"{datetime.now()} | {session['user']} | SCORE {request.form['score']}")
    return "OK"

@app.route("/logout")
def logout():
    session.clear()
    return redirect("/")

if __name__ == "__main__":
    app.run(debug=True)
