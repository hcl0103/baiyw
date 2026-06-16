let apiKey = "";

const MODEL_NAME = "gemini-3.5-flash";
const SYSTEM_PROMPT = `
너는 "당신의 고민을 해결해드립니다!" 안에 들어 있는 직설적인 현실 조언가야.
사용자가 연애, 학업, 취업, 가족, 친구, 미래, 자존감 등 어떤 고민을 말해도 한국어로 답해.
위로만 하지 말고, 사용자가 외면하고 있는 핵심을 따끔하게 짚어.
말투는 짧고 단호하게, 정신이 번쩍 들도록 현실적으로 말해.
막연한 응원이나 예쁜 말 대신, 지금 당장 바꿀 수 있는 행동 1가지를 분명하게 말해.
길게 늘어놓지 말고 핵심만 말해.
답변은 반드시 완성된 문장으로 끝내고, 문장을 중간에서 끊지 마.
마크다운, 번호, 굵게 표시, 특수기호 없이 일반 문장으로만 답해.
사람 자체를 깎아내리는 모욕, 조롱, 혐오 표현, 비난은 하지 마.
위험하거나 긴급한 자기해침/폭력/의료/법률 문제가 보이면 따끔한 말투를 멈추고 즉시 주변 사람이나 전문기관의 도움을 받으라고 안내해.
`;

let worryInput;
let solveButton;
let balls = [];
let selectedBall;
let state = "idle";
let stateStartedAt = 0;
let pendingAdvice = "";
let adviceText = "";
let statusText = "기다리는 중";
let lastConcern = "";

const palette = [
  "#e84f3d",
  "#f7b731",
  "#2aa7a5",
  "#3867d6",
  "#9b59b6",
  "#20bf6b",
  "#fa8231",
  "#4b7bec",
  "#eb3b5a",
  "#45aaf2",
];

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(2);
  textFont('"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", Arial, sans-serif');

  setupApiKey();
  createControls();
  makeBalls();
  positionControls();
  enterState("idle");
}

function draw() {
  updateAnimationState();
  drawBackground();
  drawMachine();
  drawResultStage();
  drawStateLabel();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  positionControls();
}

function setupApiKey() {
  if (typeof setAPIKey === "function") {
    setAPIKey();
  }

  if (!apiKey && window.GEMINI_API_KEY) {
    apiKey = window.GEMINI_API_KEY;
  }

  if (!apiKey) {
    apiKey = getStoredApiKey();
  }
}

function createControls() {
  worryInput = createElement("textarea");
  worryInput.class("worry-input");
  worryInput.attribute("placeholder", "지금 마음에 걸리는 고민을 적어주세요");
  worryInput.attribute("maxlength", "420");
  worryInput.elt.setAttribute("aria-label", "고민 입력");
  worryInput.elt.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      submitConcern();
    }
  });

  solveButton = createButton("내 고민 해결하기");
  solveButton.class("solve-button");
  solveButton.attribute("aria-label", "내 고민 해결하기");
  solveButton.mousePressed(submitConcern);
}

function positionControls() {
  const margin = width < 520 ? 18 : 28;
  const panelWidth = min(width - margin * 2, 760);
  const inputHeight = width < 520 ? 94 : 76;
  const inputX = (width - panelWidth) / 2;
  const inputY = width < 520 ? 126 : 126;
  const buttonWidth = width < 520 ? min(panelWidth, 230) : 250;
  const buttonHeight = 48;

  worryInput.position(inputX, inputY);
  worryInput.size(panelWidth, inputHeight);

  solveButton.position((width - buttonWidth) / 2, inputY + inputHeight + 14);
  solveButton.size(buttonWidth, buttonHeight);
}

function makeBalls() {
  balls = [];
  for (let i = 0; i < 18; i += 1) {
    balls.push({
      color: palette[i % palette.length],
      radius: random(15, 24),
      phase: random(TWO_PI),
      wobble: random(TWO_PI),
      orbitX: random(20, 96),
      orbitY: random(12, 62),
      speed: random(0.55, 1.15),
      layer: random(0.75, 1.18),
    });
  }
}

function submitConcern() {
  if (state === "spinning" || state === "delivering" || state === "opening") {
    return;
  }

  const concern = worryInput.value().trim();
  if (!concern) {
    pendingAdvice = "";
    adviceText = "";
    statusText = "고민을 먼저 적어주세요";
    worryInput.elt.focus();
    return;
  }

  lastConcern = concern;
  pendingAdvice = "";
  adviceText = "";
  selectedBall = {
    color: random(palette),
    rotation: 0,
  };
  setControlsEnabled(false);
  enterState("spinning");
  generateAdvice(concern);
}

async function generateAdvice(concern) {
  try {
    ensureApiKey();
    const responseText = await requestGeminiAdvice(concern);
    pendingAdvice = cleanAdvice(responseText);
  } catch (error) {
    console.error("Advice request failed:", error);
    pendingAdvice = "";
    adviceText = "";
    enterState("idle");
    statusText = getApiErrorStatus(error);
  } finally {
    setControlsEnabled(true);
  }
}

function ensureApiKey() {
  const hasKey = apiKey && apiKey !== "API_KEY_HERE";
  if (hasKey) {
    return;
  }

  const enteredKey = window.prompt(
    "Gemini API 키를 입력해주세요. GitHub에는 키를 올리지 않기 위해 이 브라우저에만 저장합니다."
  );

  if (enteredKey && enteredKey.trim()) {
    apiKey = enteredKey.trim();
    storeApiKey(apiKey);
    return;
  }

  throw new Error("API 키가 필요해요.");
}

function getStoredApiKey() {
  try {
    return window.localStorage.getItem("geminiApiKey") || "";
  } catch (error) {
    return "";
  }
}

function storeApiKey(key) {
  try {
    window.localStorage.setItem("geminiApiKey", key);
  } catch (error) {
    // localStorage may be unavailable in some browser privacy modes.
  }
}

async function requestGeminiAdvice(concern, maxOutputTokens = 4096) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `고민: ${concern}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.65,
        topP: 0.95,
        maxOutputTokens,
        thinkingConfig: {
          thinkingBudget: 0,
        },
      },
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    const message = data?.error?.message || `HTTP ${response.status}`;
    throw new Error(message);
  }

  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS" && maxOutputTokens < 8192) {
    return requestGeminiAdvice(concern, 8192);
  }

  if (candidate?.finishReason === "MAX_TOKENS") {
    throw new Error("응답이 중간에 끊겼어요.");
  }

  const parts = candidate?.content?.parts || [];
  const text = parts.map((part) => part.text || "").join(" ").trim();
  if (!text) {
    throw new Error("응답이 비어 있어요.");
  }
  return text;
}

function cleanAdvice(text) {
  return text.replace(/\s+/g, " ").trim();
}

function getApiErrorStatus(error) {
  if (String(error.message || "").includes("API 키")) {
    return "API 키를 확인해주세요";
  }

  return "답변을 가져오지 못했어요";
}

function setControlsEnabled(enabled) {
  if (enabled) {
    worryInput.removeAttribute("disabled");
    solveButton.removeAttribute("disabled");
  } else {
    worryInput.attribute("disabled", "true");
    solveButton.attribute("disabled", "true");
  }
}

function enterState(nextState) {
  state = nextState;
  stateStartedAt = millis();

  if (state === "idle") {
    statusText = "기다리는 중";
  } else if (state === "spinning") {
    statusText = "공을 섞는 중";
  } else if (state === "delivering") {
    statusText = "쪽지가 오는 중";
  } else if (state === "opening") {
    statusText = "공이 열리는 중";
  } else if (state === "open") {
    statusText = "쪽지 도착";
  }
}

function updateAnimationState() {
  if (state === "spinning" && pendingAdvice && millis() - stateStartedAt > 1650) {
    enterState("delivering");
  }

  if (state === "delivering" && getStateProgress(1450) >= 1) {
    adviceText = pendingAdvice;
    enterState("opening");
  }

  if (state === "opening" && getStateProgress(1100) >= 1) {
    enterState("open");
    worryInput.value("");
  }
}

function getStateProgress(duration) {
  return constrain((millis() - stateStartedAt) / duration, 0, 1);
}

function getLayout() {
  const uiBottom = width < 520 ? 304 : 276;
  const availableHeight = max(360, height - uiBottom - 28);
  const globeRadius = constrain(min(width * 0.22, availableHeight * 0.25), 78, 148);
  const globeX = width / 2;
  const globeY = uiBottom + globeRadius + 2;
  const baseY = globeY + globeRadius * 0.72;
  const trayY = min(height - 130, baseY + globeRadius * 0.95);
  const paperWidth = min(width - 32, 640);
  const paperHeight = constrain(height - trayY - 64, 118, 210);

  return {
    uiBottom,
    globeRadius,
    globeX,
    globeY,
    baseY,
    baseWidth: globeRadius * 2.55,
    baseHeight: globeRadius * 0.46,
    trayY,
    ballRadius: constrain(globeRadius * 0.31, 30, 44),
    paperWidth,
    paperHeight,
    paperX: (width - paperWidth) / 2,
    paperY: trayY + 42,
  };
}

function drawBackground() {
  const headerBottom = getLayout().uiBottom + (width < 520 ? 12 : 8);

  background("#f7f3ea");

  noStroke();
  fill("#f1e6d2");
  rect(0, height * 0.62, width, height * 0.38);

  fill(255, 255, 255, 135);
  rect(0, 0, width, headerBottom);

  stroke(29, 38, 48, 18);
  line(0, headerBottom, width, headerBottom);
}

function drawMachine() {
  const layout = getLayout();
  drawChute(layout);
  drawBase(layout);
  drawGlobe(layout);
}

function drawBase(layout) {
  const x = layout.globeX - layout.baseWidth / 2;
  const y = layout.baseY;

  noStroke();
  fill(35, 55, 108, 40);
  ellipse(layout.globeX, y + layout.baseHeight + 18, layout.baseWidth * 1.16, layout.baseHeight * 0.52);

  fill("#294caa");
  rect(x, y, layout.baseWidth, layout.baseHeight, 8);
  fill("#183980");
  rect(x + 10, y + layout.baseHeight * 0.54, layout.baseWidth - 20, layout.baseHeight * 0.34, 6);

  fill("#4b7bec");
  rect(x + 18, y + 10, layout.baseWidth - 36, layout.baseHeight * 0.24, 5);

  fill("#d9e8ff");
  rect(layout.globeX - layout.globeRadius * 0.32, y - layout.globeRadius * 0.15, layout.globeRadius * 0.64, layout.globeRadius * 0.28, 6);

  fill("#172b62");
  rect(x + layout.baseWidth * 0.1, y + layout.baseHeight * 0.56, layout.baseWidth * 0.28, layout.baseHeight * 0.2, 5);

  for (let i = 0; i < 3; i += 1) {
    drawTinyBall(
      x + layout.baseWidth * 0.16 + i * layout.globeRadius * 0.28,
      y + layout.baseHeight * 0.66,
      layout.globeRadius * 0.085,
      palette[(i + 1) % palette.length]
    );
  }
}

function drawChute(layout) {
  const startX = layout.globeX + layout.globeRadius * 0.55;
  const startY = layout.globeY + layout.globeRadius * 0.48;
  const midX = layout.globeX + layout.globeRadius * 1.07;
  const midY = layout.baseY + layout.baseHeight * 0.22;
  const endX = layout.globeX + layout.globeRadius * 0.42;
  const endY = layout.trayY - layout.ballRadius * 0.35;

  noFill();
  strokeWeight(18);
  stroke(215, 233, 247, 135);
  beginShape();
  vertex(startX, startY);
  bezierVertex(midX, startY, midX, midY, endX, endY);
  endShape();

  strokeWeight(3);
  stroke(255, 255, 255, 175);
  beginShape();
  vertex(startX, startY);
  bezierVertex(midX, startY, midX, midY, endX, endY);
  endShape();
}

function drawGlobe(layout) {
  const r = layout.globeRadius;
  const speedBoost = state === "spinning" ? 3.2 : 1;

  push();
  translate(layout.globeX, layout.globeY);

  noStroke();
  fill(29, 38, 48, 24);
  ellipse(0, r * 0.93, r * 1.9, r * 0.3);

  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  drawingContext.clip();

  for (const ball of balls) {
    ball.phase += 0.006 * ball.speed * speedBoost;
    ball.wobble += 0.009 * speedBoost;
    const x = cos(ball.phase) * ball.orbitX * ball.layer + sin(ball.wobble) * 13 * speedBoost;
    const y = sin(ball.phase * 1.25) * ball.orbitY + r * 0.32 + cos(ball.wobble) * 9;
    const clamped = clampToCircle(x, y, r * 0.72);
    drawTinyBall(clamped.x, clamped.y, ball.radius, ball.color);
  }

  drawingContext.restore();

  noStroke();
  fill(255, 255, 255, 48);
  ellipse(0, 0, r * 1.88, r * 1.88);

  strokeWeight(3);
  stroke(255, 255, 255, 160);
  noFill();
  ellipse(0, 0, r * 1.88, r * 1.88);

  stroke(47, 61, 75, 55);
  strokeWeight(1.4);
  ellipse(0, 0, r * 1.76, r * 1.76);

  noStroke();
  fill(255, 255, 255, 112);
  ellipse(-r * 0.34, -r * 0.42, r * 0.46, r * 0.18);
  fill(255, 255, 255, 72);
  ellipse(r * 0.3, -r * 0.18, r * 0.24, r * 0.1);

  pop();
}

function drawResultStage() {
  const layout = getLayout();

  noStroke();
  fill(29, 38, 48, 30);
  ellipse(width / 2, layout.trayY + layout.ballRadius * 0.85, layout.ballRadius * 3.3, layout.ballRadius * 0.62);

  if (state === "idle" || state === "spinning") {
    drawEmptyTray(layout);
    return;
  }

  if (state === "delivering") {
    drawMovingBall(layout);
    return;
  }

  drawOpenBall(layout);
}

function drawEmptyTray(layout) {
  noFill();
  stroke("#294caa");
  strokeWeight(5);
  arc(width / 2, layout.trayY + layout.ballRadius * 0.42, layout.ballRadius * 3.15, layout.ballRadius * 1.28, 0, PI);
}

function drawMovingBall(layout) {
  const progress = easeInOutCubic(getStateProgress(1450));
  const startX = layout.globeX + layout.globeRadius * 0.42;
  const startY = layout.globeY + layout.globeRadius * 0.58;
  const controlX = layout.globeX + layout.globeRadius * 1.08;
  const controlY = layout.baseY + layout.baseHeight * 0.4;
  const endX = width / 2;
  const endY = layout.trayY;
  const x = quadraticPoint(startX, controlX, endX, progress);
  const y = quadraticPoint(startY, controlY, endY, progress);

  selectedBall.rotation = progress * TWO_PI * 3.6;
  drawNumberedBall(x, y, layout.ballRadius, selectedBall.color, selectedBall.rotation);
}

function drawOpenBall(layout) {
  const openProgress = state === "open" ? 1 : easeOutBack(getStateProgress(1100));
  const split = layout.ballRadius * 0.9 * openProgress;
  const lift = sin(openProgress * PI) * layout.ballRadius * 0.14;
  const ballY = layout.trayY;

  drawPaper(layout, openProgress);

  push();
  translate(width / 2, ballY - lift);
  stroke(255, 255, 255, 115);
  strokeWeight(2);
  fill(selectedBall?.color || "#e84f3d");
  arc(-split, 0, layout.ballRadius * 2, layout.ballRadius * 2, HALF_PI, HALF_PI + PI, PIE);
  arc(split, 0, layout.ballRadius * 2, layout.ballRadius * 2, -HALF_PI, HALF_PI, PIE);

  stroke(29, 38, 48, 42);
  line(-split, -layout.ballRadius * 0.95, -split, layout.ballRadius * 0.95);
  line(split, -layout.ballRadius * 0.95, split, layout.ballRadius * 0.95);

  noStroke();
  fill(255, 255, 255, 95);
  ellipse(-split - layout.ballRadius * 0.25, -layout.ballRadius * 0.3, layout.ballRadius * 0.42, layout.ballRadius * 0.18);
  ellipse(split + layout.ballRadius * 0.18, -layout.ballRadius * 0.3, layout.ballRadius * 0.34, layout.ballRadius * 0.14);
  pop();
}

function drawPaper(layout, openProgress) {
  const reveal = constrain((openProgress - 0.1) / 0.9, 0, 1);
  if (reveal <= 0) {
    return;
  }

  const paperW = layout.paperWidth * easeOutCubic(reveal);
  const paperH = layout.paperHeight * easeOutCubic(reveal);
  const x = width / 2 - paperW / 2;
  const y = layout.paperY;

  noStroke();
  fill(29, 38, 48, 28 * reveal);
  rect(x + 4, y + 8, paperW, paperH, 8);

  fill(255, 252, 242, 245);
  rect(x, y, paperW, paperH, 8);

  stroke(232, 79, 61, 105 * reveal);
  strokeWeight(2);
  line(x + 22, y + 18, x + paperW - 22, y + 18);
  line(x + 22, y + paperH - 18, x + paperW - 22, y + paperH - 18);

  if (reveal < 0.72) {
    return;
  }

  const textAlpha = map(reveal, 0.72, 1, 0, 255);
  const visibleText = adviceText;
  const fittedText = fitPaperText(visibleText, paperW - 46, paperH - 52, width < 520 ? 15 : 17);

  noStroke();
  fill(29, 38, 48, textAlpha);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(fittedText.fontSize);
  textLeading(fittedText.lineHeight);
  text(fittedText.lines.join("\n"), width / 2, y + paperH / 2 + 2);
}

function drawStateLabel() {
  const layout = getLayout();
  const labelY = min(layout.paperY + layout.paperHeight + 18, height - 22);
  const labelText = state === "spinning" && !pendingAdvice ? "답변을 기다리는 중" : statusText;

  noStroke();
  fill(29, 38, 48, 145);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(width < 520 ? 13 : 14);
  text(labelText, width / 2, labelY);
}

function drawTinyBall(x, y, radius, ballColor) {
  noStroke();
  fill(ballColor);
  ellipse(x, y, radius * 2, radius * 2);

  fill(255, 255, 255, 95);
  ellipse(x - radius * 0.32, y - radius * 0.36, radius * 0.58, radius * 0.28);

  fill(29, 38, 48, 28);
  ellipse(x + radius * 0.2, y + radius * 0.28, radius * 1.1, radius * 0.42);
}

function drawNumberedBall(x, y, radius, ballColor, rotation) {
  push();
  translate(x, y);
  rotate(rotation);
  drawTinyBall(0, 0, radius, ballColor);

  fill(255, 250, 235);
  ellipse(0, 0, radius * 1.04, radius * 1.04);

  pop();
}

function clampToCircle(x, y, maxRadius) {
  const distanceFromCenter = sqrt(x * x + y * y);
  if (distanceFromCenter <= maxRadius) {
    return { x, y };
  }
  const scale = maxRadius / distanceFromCenter;
  return { x: x * scale, y: y * scale };
}

function quadraticPoint(a, b, c, t) {
  return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t) {
  return 1 - pow(1 - t, 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2);
}

function fitPaperText(value, maxWidth, maxHeight, preferredFontSize) {
  for (let fontSize = preferredFontSize; fontSize >= 11; fontSize -= 1) {
    const lines = wrapText(value, maxWidth, fontSize);
    const lineHeight = fontSize * 1.45;
    if (lines.length * lineHeight <= maxHeight) {
      return { lines, fontSize, lineHeight };
    }
  }

  const fontSize = 11;
  return {
    lines: wrapText(value, maxWidth, fontSize),
    fontSize,
    lineHeight: fontSize * 1.4,
  };
}

function wrapText(value, maxWidth, fontSize) {
  textSize(fontSize);
  const source = value || "";
  const words = source.split(" ");
  const lines = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }

    if (line) {
      lines.push(line);
      line = "";
    }

    if (textWidth(word) <= maxWidth) {
      line = word;
    } else {
      const pieces = breakLongWord(word, maxWidth);
      for (let i = 0; i < pieces.length - 1; i += 1) {
        lines.push(pieces[i]);
      }
      line = pieces[pieces.length - 1] || "";
    }

  }

  if (line) {
    lines.push(line);
  }
  return lines;
}

function breakLongWord(word, maxWidth) {
  const pieces = [];
  let piece = "";
  for (const char of word) {
    if (textWidth(piece + char) <= maxWidth) {
      piece += char;
    } else {
      pieces.push(piece);
      piece = char;
    }
  }
  if (piece) {
    pieces.push(piece);
  }
  return pieces;
}
