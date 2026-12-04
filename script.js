
"use strict";

// ==========================================
// NOVACALC - PREMIUM CALCULATOR
// Safe recursive-descent mathematical parser
// ==========================================

const $ = (selector) => document.querySelector(selector);

const expressionDisplay = $("#expression");
const resultDisplay = $("#result");
const scientificGrid = $("#scientificGrid");
const historyPanel = $("#historyPanel");
const historyList = $("#historyList");
const toast = $("#toast");

let expression = "";
let lastResult = 0;
let memory = 0;
let hasMemory = false;
let angleMode = "DEG";
let justCalculated = false;
let currentError = false;

const STORAGE = {
    history: "novacalc_history",
    theme: "novacalc_theme"
};

function safeLoad(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    } catch {
        return fallback;
    }
}

function safeSave(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        showToast("Unable to save data");
    }
}

// ==========================================
// SAFE MATHEMATICAL EXPRESSION PARSER
// ==========================================

function tokenize(input) {
    const tokens = [];
    let i = 0;

    while (i < input.length) {
        const rest = input.slice(i);

        if (/\s/.test(input[i])) {
            i++;
            continue;
        }

        const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);

        if (number) {
            const value = Number(number[0]);

            if (!Number.isFinite(value)) {
                throw Error("Invalid number");
            }

            tokens.push({ type: "number", value });
            i += number[0].length;
            continue;
        }

        const identifier = rest.match(/^[a-zA-Z]+/);

        if (identifier) {
            const name = identifier[0].toLowerCase();

            if (!["sin", "cos", "tan", "log", "ln", "sqrt", "pi", "e"].includes(name)) {
                throw Error("Unknown function or constant");
            }

            tokens.push({ type: "identifier", value: name });
            i += identifier[0].length;
            continue;
        }

        if ("+-*/^!%()".includes(input[i])) {
            tokens.push({ type: input[i], value: input[i] });
            i++;
            continue;
        }

        throw Error("Invalid character");
    }

    return tokens;
}

function factorial(n) {
    if (!Number.isInteger(n) || n < 0 || n > 170) {
        throw Error("Factorial requires an integer from 0 to 170");
    }

    let answer = 1;

    for (let i = 2; i <= n; i++) {
        answer *= i;
    }

    return answer;
}

function toRadians(value) {
    return angleMode === "DEG"
        ? value * Math.PI / 180
        : value;
}

function checkNumber(value) {
    if (!Number.isFinite(value)) {
        throw Error("Math error: result is undefined");
    }

    if (Math.abs(value) > 1e15) {
        throw Error("Number is too large");
    }

    return value;
}

function parseExpression(input) {
    const tokens = tokenize(input);
    let position = 0;

    function peek() {
        return tokens[position];
    }

    function consume(type) {
        if (!peek() || peek().type !== type) {
            throw Error("Invalid mathematical expression");
        }

        return tokens[position++];
    }

    function parseAddSub() {
        let value = parseMulDiv();

        while (peek() && (peek().type === "+" || peek().type === "-")) {
            const operator = tokens[position++].type;
            const right = parseMulDiv();

            value = operator === "+"
                ? value + right
                : value - right;
        }

        return checkNumber(value);
    }

    function parseMulDiv() {
        let value = parseUnary();

        while (peek() && (peek().type === "*" || peek().type === "/")) {
            const operator = tokens[position++].type;
            const right = parseUnary();

            if (operator === "/" && right === 0) {
                throw Error("Cannot divide by zero");
            }

            value = operator === "*"
                ? value * right
                : value / right;
        }

        return checkNumber(value);
    }

    function parseUnary() {
        if (peek()?.type === "+") {
            position++;
            return parseUnary();
        }

        if (peek()?.type === "-") {
            position++;
            return -parseUnary();
        }

        return parsePower();
    }

    function parsePower() {
        let value = parsePostfix();

        if (peek()?.type === "^") {
            position++;
            const exponent = parseUnary();
            value = Math.pow(value, exponent);
        }

        return checkNumber(value);
    }

    function parsePostfix() {
        let value = parsePrimary();

        while (peek() && (peek().type === "!" || peek().type === "%")) {
            const operator = tokens[position++].type;

            if (operator === "!") {
                value = factorial(value);
            } else {
                value /= 100;
            }

            value = checkNumber(value);
        }

        return value;
    }

    function parsePrimary() {
        const token = peek();

        if (!token) {
            throw Error("Incomplete expression");
        }

        if (token.type === "number") {
            position++;
            return token.value;
        }

        if (token.type === "(") {
            position++;
            const value = parseAddSub();
            consume(")");
            return value;
        }

        if (token.type === "identifier") {
            position++;

            const name = token.value;

            if (name === "pi") return Math.PI;
            if (name === "e") return Math.E;

            consume("(");
            const argument = parseAddSub();
            consume(")");

            let value;

            switch (name) {
                case "sin":
                    value = Math.sin(toRadians(argument));
                    break;

                case "cos":
                    value = Math.cos(toRadians(argument));
                    break;

                case "tan": {
                    const radians = toRadians(argument);

                    if (Math.abs(Math.cos(radians)) < 1e-12) {
                        throw Error("Tangent is undefined at this angle");
                    }

                    value = Math.tan(radians);
                    break;
                }

                case "sqrt":
                    if (argument < 0) {
                        throw Error("Square root of a negative number");
                    }
                    value = Math.sqrt(argument);
                    break;

                case "log":
                    if (argument <= 0) {
                        throw Error("Logarithm requires a positive number");
                    }
                    value = Math.log10(argument);
                    break;

                case "ln":
                    if (argument <= 0) {
                        throw Error("Natural logarithm requires a positive number");
                    }
                    value = Math.log(argument);
                    break;

                default:
                    throw Error("Unknown function");
            }

            return checkNumber(value);
        }

        throw Error("Invalid expression");
    }

    if (!tokens.length) {
        throw Error("Enter a calculation");
    }

    const answer = parseAddSub();

    if (position !== tokens.length) {
        throw Error("Invalid expression");
    }

    return checkNumber(answer);
}

// ==========================================
// DISPLAY AND FORMATTING
// ==========================================

function formatNumber(number) {
    if (!Number.isFinite(number)) return "Error";

    if (Object.is(number, -0)) number = 0;

    const rounded = Number(number.toPrecision(12));

    return String(rounded);
}

function formatExpression(value) {
    return value
        .replaceAll("*", "×")
        .replaceAll("/", "÷")
        .replaceAll("sqrt(", "√(")
        .replaceAll("pi", "π");
}

function updateDisplay() {
    expressionDisplay.textContent = expression
        ? formatExpression(expression)
        : "0";

    $("#memoryIndicator").textContent = hasMemory ? "M" : "";
    $("#angleIndicator").textContent = angleMode;

    if (!expression) {
        resultDisplay.textContent = "0";
        return;
    }

    try {
        const answer = parseExpression(expression);
        resultDisplay.textContent = formatNumber(answer);
        currentError = false;
    } catch (error) {
        // Keep the previous result while an expression is incomplete.
        // Show errors only after an explicit calculation.
        if (currentError) {
            resultDisplay.textContent = error.message;
        } else {
            resultDisplay.textContent = "…";
        }
    }
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2000);
}

// ==========================================
// INPUT HANDLING
// ==========================================

function appendValue(value) {
    const isOperator = ["+", "-", "*", "/", "^"].includes(value);

    if (justCalculated && !isOperator && value !== "!" && value !== "%") {
        expression = "";
    }

    if (justCalculated && isOperator) {
        // Continue from the previous result.
        expression = formatNumber(lastResult);
    }

    justCalculated = false;
    currentError = false;

    const last = expression.slice(-1);

    if (value === ".") {
        const currentNumber = expression.split(/[+\-*/^()%]/).pop();

        if (currentNumber.includes(".")) return;

        if (!currentNumber) value = "0.";
    }

    if (isOperator) {
        if (!expression && value !== "-") return;

        if (["+", "-", "*", "/", "^"].includes(last)) {
            if (value === "-" && last !== "-") {
                expression += value;
            } else {
                expression = expression.slice(0, -1) + value;
            }
        } else {
            expression += value;
        }
    } else if (value === "!" || value === "%") {
        if (!expression || !/[\d)]$/.test(expression)) return;
        expression += value;
    } else if (value === ")") {
        const opens = (expression.match(/\(/g) || []).length;
        const closes = (expression.match(/\)/g) || []).length;

        if (!expression || opens <= closes || !/[\d)!%]$/.test(expression)) return;

        expression += value;
    } else if (value === "(") {
        if (/[\d)]$/.test(last)) {
            expression += "*";
        }

        expression += value;
    } else {
        if (value === "pi" || value === "e" || value.endsWith("(")) {
            if (/[\d)]$/.test(last)) expression += "*";
        }

        expression += value;
    }

    updateDisplay();
}

function clearCalculator() {
    expression = "";
    lastResult = 0;
    justCalculated = false;
    currentError = false;
    updateDisplay();
}

function deleteLast() {
    if (justCalculated) {
        clearCalculator();
        return;
    }

    expression = expression.slice(0, -1);
    currentError = false;
    updateDisplay();
}

function toggleSign() {
    if (!expression) {
        expression = "-";
    } else if (justCalculated) {
        expression = `-(${formatNumber(lastResult)})`;
        justCalculated = false;
    } else if (expression.startsWith("-(") && expression.endsWith(")")) {
        expression = expression.slice(2, -1);
    } else {
        expression = `-(${expression})`;
    }

    currentError = false;
    updateDisplay();
}

function calculate() {
    if (!expression) return;

    try {
        const answer = parseExpression(expression);
        lastResult = answer;

        const originalExpression = expression;
        const formattedAnswer = formatNumber(answer);

        resultDisplay.textContent = formattedAnswer;
        currentError = false;
        justCalculated = true;

        addHistory(originalExpression, formattedAnswer);

        resultDisplay.style.animation = "none";
        void resultDisplay.offsetWidth;
        resultDisplay.style.animation = "";

    } catch (error) {
        currentError = true;
        resultDisplay.textContent = error.message;
        showToast(error.message);
    }
}

function applyPercent() {
    appendValue("%");
}

// ==========================================
// MEMORY FUNCTIONS
// ==========================================

function getCurrentValue() {
    if (!expression) return lastResult;

    return parseExpression(expression);
}

function memoryAction(action) {
    try {
        switch (action) {
            case "memory-clear":
                memory = 0;
                hasMemory = false;
                showToast("Memory cleared");
                break;

            case "memory-recall":
                if (!hasMemory) {
                    showToast("Memory is empty");
                    return;
                }

                if (justCalculated) expression = "";

                appendValue(formatNumber(memory));
                showToast("Memory recalled");
                return;

            case "memory-add":
                memory += getCurrentValue();
                hasMemory = true;
                showToast("Added to memory");
                break;

            case "memory-subtract":
                memory -= getCurrentValue();
                hasMemory = true;
                showToast("Subtracted from memory");
                break;
        }

        updateDisplay();

    } catch (error) {
        showToast(error.message);
    }
}

// ==========================================
// CALCULATION HISTORY
// ==========================================

let history = safeLoad(STORAGE.history, []);

if (!Array.isArray(history)) history = [];

function addHistory(originalExpression, answer) {
    history.unshift({
        expression: originalExpression,
        result: answer,
        time: Date.now()
    });

    history = history.slice(0, 50);

    safeSave(STORAGE.history, history);
    renderHistory();
}

function renderHistory() {
    if (!history.length) {
        historyList.innerHTML =
            '<p class="empty-history">No calculations yet.</p>';
        return;
    }

    historyList.replaceChildren();

    history.forEach((item) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "history-item";
        card.setAttribute("aria-label", `Reuse result ${item.result}`);

        const expr = document.createElement("span");
        expr.className = "history-expression";
        expr.textContent = formatExpression(item.expression);

        const result = document.createElement("span");
        result.className = "history-result";
        result.textContent = "= " + item.result;

        const time = document.createElement("span");
        time.className = "history-time";
        time.textContent = new Date(item.time).toLocaleString();

        card.append(expr, result, time);

        card.addEventListener("click", () => {
            expression = item.expression;
            justCalculated = false;
            currentError = false;
            updateDisplay();
            closeHistory();
        });

        historyList.appendChild(card);
    });
}

function clearHistory() {
    history = [];
    safeSave(STORAGE.history, history);
    renderHistory();
    showToast("History cleared");
}

function openHistory() {
    historyPanel.classList.add("open");
    historyPanel.setAttribute("aria-hidden", "false");
    $("#closeHistory").focus();
}

function closeHistory() {
    historyPanel.classList.remove("open");
    historyPanel.setAttribute("aria-hidden", "true");
    $("#historyToggle").focus();
}

// ==========================================
// DARK AND LIGHT THEME
// ==========================================

function applyTheme(theme) {
    document.body.classList.toggle("light", theme === "light");

    $("#themeToggle").textContent =
        theme === "light" ? "☾" : "☀";

    safeSave(STORAGE.theme, theme);
}

const savedTheme = safeLoad(STORAGE.theme, "dark");
applyTheme(savedTheme === "light" ? "light" : "dark");

$("#themeToggle").addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("light")
        ? "dark"
        : "light";

    applyTheme(nextTheme);
});

// ==========================================
// STANDARD / SCIENTIFIC MODE
// ==========================================

document.querySelectorAll(".mode-btn").forEach((button) => {
    button.addEventListener("click", () => {
        const mode = button.dataset.mode;
        const scientific = mode === "scientific";

        document.querySelectorAll(".mode-btn").forEach((btn) => {
            btn.classList.toggle("active", btn === button);
        });

        $(".mode-switch").classList.toggle("scientific", scientific);

        scientificGrid.hidden = !scientific;

        $("#modeLabel").textContent =
            scientific ? "SCIENTIFIC MODE" : "STANDARD MODE";
    });
});

// ==========================================
// DEGREE / RADIAN MODE
// ==========================================

function toggleAngle() {
    angleMode = angleMode === "DEG" ? "RAD" : "DEG";

    $("#angleToggle").textContent = angleMode;

    updateDisplay();
}

$("#angleToggle").addEventListener("click", toggleAngle);

// ==========================================
// BUTTON EVENTS
// ==========================================

document.querySelectorAll("[data-value]").forEach((button) => {
    button.addEventListener("click", () => {
        appendValue(button.dataset.value);
    });
});

document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
        const action = button.dataset.action;

        switch (action) {
            case "clear":
                clearCalculator();
                break;

            case "delete":
                deleteLast();
                break;

            case "sign":
                toggleSign();
                break;

            case "calculate":
                calculate();
                break;

            case "percent":
                applyPercent();
                break;

            default:
                if (action.startsWith("memory-")) {
                    memoryAction(action);
                }
        }
    });
});

// ==========================================
// KEYBOARD SUPPORT
// ==========================================

document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;

    if (/^\d$/.test(key)) {
        appendValue(key);
    } else if (["+", "-", "*", "/", "^", ".", "(", ")", "!", "%"].includes(key)) {
        appendValue(key);
    } else if (key === "Enter" || key === "=") {
        event.preventDefault();
        calculate();
    } else if (key === "Backspace") {
        event.preventDefault();
        deleteLast();
    } else if (key === "Escape") {
        clearCalculator();
        closeHistory();
    }
});

// ==========================================
// COPY RESULT
// ==========================================

$("#copyBtn").addEventListener("click", async () => {
    try {
        const value = getCurrentValue();

        await navigator.clipboard.writeText(formatNumber(value));

        showToast("Result copied successfully!");
    } catch {
        showToast("Nothing valid to copy");
    }
});

// ==========================================
// HISTORY PANEL EVENTS
// ==========================================

$("#historyToggle").addEventListener("click", openHistory);
$("#closeHistory").addEventListener("click", closeHistory);
$("#clearHistory").addEventListener("click", clearHistory);

document.addEventListener("click", (event) => {
    if (
        historyPanel.classList.contains("open") &&
        !historyPanel.contains(event.target) &&
        !$("#historyToggle").contains(event.target)
    ) {
        historyPanel.classList.remove("open");
        historyPanel.setAttribute("aria-hidden", "true");
    }
});

// ==========================================
// INITIALIZE APPLICATION
// ==========================================

renderHistory();
updateDisplay();
