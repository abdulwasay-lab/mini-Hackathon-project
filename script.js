// Battle Duel AI — Modern Minimax-ish adaptive prediction
// Persists stats & player behavior across sessions using localStorage

const X_ATTACK = 'attack';
const X_DEFEND = 'defend';
const X_HEAL   = 'heal';

let playerHP = 100, aiHP = 100;
let wins = 0, losses = 0, draws = 0;

// Load persisted stats
const store = JSON.parse(localStorage.getItem('battle_duel_ai_store') || '{}');
if (store.wins) wins = store.wins;
if (store.losses) losses = store.losses;
if (store.draws) draws = store.draws;
let playerHistory = store.playerHistory || []; // sequence of player's past moves

// Elements
const winsEl = document.getElementById('wins');
const lossesEl = document.getElementById('losses');
const drawsEl = document.getElementById('draws');
const playerHpEl = document.getElementById('playerHp');
const aiHpEl = document.getElementById('aiHp');
const statusEl = document.getElementById('status');
const logEl = document.getElementById('log');

const attackS = document.getElementById('attackSound');
const healS   = document.getElementById('healSound');
const defendS = document.getElementById('defendSound');

document.querySelectorAll('.btn[data-move]').forEach(btn => {
  btn.addEventListener('click', () => playerMove(btn.dataset.move));
});
document.getElementById('resetAll').addEventListener('click', () => {
  wins = losses = draws = 0;
  playerHistory = [];
  persist();
  updateScore();
  log('<em>Stats & AI memory reset.</em>');
});

function persist(){
  localStorage.setItem('battle_duel_ai_store', JSON.stringify({
    wins, losses, draws, playerHistory
  }));
}

function updateHp(){
  playerHpEl.style.width = playerHP + '%';
  aiHpEl.style.width = aiHP + '%';
}
function updateScore(){
  winsEl.textContent = wins;
  lossesEl.textContent = losses;
  drawsEl.textContent = draws;
}
function log(msg){
  const el = document.createElement('div');
  el.innerHTML = msg;
  logEl.appendChild(el);
  logEl.scrollTop = logEl.scrollHeight;
}

// --- Evaluation function (from AI perspective) ---
// Higher is better for AI
function evalOutcome(playerMove, aiMove){
  let score = 0;
  // immediate tactical value
  if (aiMove === X_ATTACK && playerMove !== X_DEFEND) score += 20;
  if (aiMove === X_DEFEND && playerMove === X_ATTACK) score += 10;
  if (aiMove === X_HEAL   && aiHP < 80) score += 12;

  // strategic nudges based on HP differences
  const hpDiff = aiHP - playerHP;
  if (hpDiff < -20 && aiMove === X_HEAL) score += 5;   // behind → value heal a bit more
  if (hpDiff >  20 && aiMove === X_ATTACK) score += 5; // ahead → push attack

  // small penalty if healing while full
  if (aiMove === X_HEAL && aiHP >= 95) score -= 8;

  return score;
}

// --- Predict player's next move from history ---
function predictPlayerMove(){
  // use last 5 samples frequency + score-based weighting
  const recent = playerHistory.slice(-5);
  if (recent.length === 0) return null;
  const counts = { attack:0, defend:0, heal:0 };
  for (const m of recent) counts[m]++;

  // if AI is losing more, assume player repeats their high-success action more
  const totalGames = wins + losses + draws;
  const losingBias = totalGames > 0 && losses > wins ? 1.2 : 1.0;

  let best = null, bestVal = -Infinity;
  for (const [move, c] of Object.entries(counts)){
    const v = c * losingBias;
    if (v > bestVal){ bestVal = v; best = move; }
  }
  return best; // may be null
}

// --- Minimax-lite with prediction ---
function aiChoice(){
  const moves = [X_ATTACK, X_DEFEND, X_HEAL];
  const prediction = predictPlayerMove();

  let bestMove = X_ATTACK, bestVal = -Infinity;

  for (const m of moves){
    // If we have a prediction, prioritize countering it;
    // otherwise average against all possible player moves.
    let val;
    if (prediction){
      val = evalOutcome(prediction, m);
    } else {
      val = evalOutcome(X_ATTACK, m) + evalOutcome(X_DEFEND, m) + evalOutcome(X_HEAL, m);
    }
    if (val > bestVal){ bestVal = val; bestMove = m; }
  }
  return bestMove;
}

function playSound(type){
  try{
    if (type === X_ATTACK) attackS.play();
    if (type === X_HEAL)   healS.play();
    if (type === X_DEFEND) defendS.play();
  }catch(e){ /* ignore autoplay restrictions */ }
}

function applyMoves(pMove, aMove){
  let dmg;
  if (pMove === X_ATTACK){
    playSound(X_ATTACK);
    if (aMove === X_DEFEND){ log('AI blocked your attack!'); playSound(X_DEFEND); }
    else { dmg = 20; aiHP = Math.max(0, aiHP - dmg); log(`You dealt ${dmg} damage!`); }
  }
  if (pMove === X_DEFEND && aMove === X_ATTACK){
    dmg = 10; aiHP = Math.max(0, aiHP - dmg); log(`You countered! AI lost ${dmg}.`); playSound(X_DEFEND);
  }
  if (pMove === X_HEAL){
    playerHP = Math.min(100, playerHP + 15); log('You healed 15 HP ❤️'); playSound(X_HEAL);
  }

  if (aMove === X_ATTACK){
    if (pMove === X_DEFEND){ log('You blocked AI attack!'); playSound(X_DEFEND); }
    else { dmg = 20; playerHP = Math.max(0, playerHP - dmg); log(`AI dealt ${dmg} damage!`); playSound(X_ATTACK); }
  }
  if (aMove === X_DEFEND && pMove === X_ATTACK){
    dmg = 10; playerHP = Math.max(0, playerHP - dmg); log(`AI countered! You lost ${dmg}.`); playSound(X_DEFEND);
  }
  if (aMove === X_HEAL){
    aiHP = Math.min(100, aiHP + 15); log('AI healed 15 HP ❤️'); playSound(X_HEAL);
  }

  updateHp();
}

function playerMove(move){
  if (playerHP <= 0 || aiHP <= 0) return;
  playerHistory.push(move);
  persist();
  const aMove = aiChoice();
  log(`<strong>You:</strong> ${move} | <strong>AI:</strong> ${aMove}`);
  applyMoves(move, aMove);
  checkEnd();
}

function checkEnd(){
  if (playerHP <= 0 && aiHP <= 0){
    draws++; statusEl.className = 'status draw'; statusEl.textContent = "It's a draw! 🤝"; endRound();
  } else if (playerHP <= 0){
    losses++; statusEl.className = 'status lose'; statusEl.textContent = 'You lost! 😢'; endRound();
  } else if (aiHP <= 0){
    wins++; statusEl.className = 'status win'; statusEl.textContent = 'You won! 🎉'; endRound();
  }
  updateScore();
  persist();
}

function endRound(){
  setTimeout(()=>{
    playerHP = 100; aiHP = 100;
    updateHp();
    statusEl.className = 'status';
    statusEl.textContent = 'New round! Choose your move.';
    log('<em>— New round begins —</em>');
  }, 1600);
}

// init
updateHp();
updateScore();
