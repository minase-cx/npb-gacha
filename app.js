"use strict";
const statusNode = document.getElementById("status");
const retryButton = document.getElementById("retry");
const PLAYER_URL = /^https:\/\/npb\.jp\/bis\/players\/[0-9]+\.html$/;

function randomIndex(size) {
  // Rejection sampling avoids modulo bias, even if the player count changes.
  const limit = Math.floor(0x100000000 / size) * size;
  const number = new Uint32Array(1);
  do { crypto.getRandomValues(number); } while (number[0] >= limit);
  return number[0] % size;
}

async function draw() {
  retryButton.style.display = "none";
  statusNode.textContent = "選手を抽選しています…";
  try {
    const res = await fetch("./players.json", {cache: "no-store"});
    if (!res.ok) throw new Error("データを取得できませんでした");
    const payload = await res.json();
    const players = payload.players;
    if (!Array.isArray(players) || players.length === 0) throw new Error("選手データが空です");
    const urls = [...new Set(players)].filter(v => typeof v === "string" && PLAYER_URL.test(v));
    if (urls.length !== players.length) throw new Error("選手データの形式に問題があります");
    location.replace(urls[randomIndex(urls.length)]);
  } catch (err) {
    console.error(err);
    statusNode.textContent = "抽選に失敗しました。通信環境を確認して再試行してください。";
    retryButton.style.display = "inline-block";
  }
}
retryButton.addEventListener("click", draw);
draw();
