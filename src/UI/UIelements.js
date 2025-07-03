import gsap from 'gsap';

export function showMessage(message, callback) {
  const box = document.getElementById('messageBox');
  box.style.display = 'block';
  box.textContent = '';
  let i = 0;
  const speed = 20; // Typing speed in ms

  function type() {
    if (i < message.length) {
      box.textContent += message.charAt(i);
      i++;
      setTimeout(type, speed);
    } else if (callback) {
      callback();
    }
  }

  type();
}

// Later, on game over:
export function handleGameOver() {
  const gameOver = document.querySelector('.game-over');
  const againButton = document.querySelector('.again');

  const tl = gsap.timeline({ defaults: { ease: 'power1.inOut' } });

  // Step 1: Show the "Game Over" text
  tl.fromTo(
    gameOver,
    {
      opacity: 0,
      y: 60,
      scale: 1,
      display: 'none',
    },
    {
      display: 'block',
      duration: 1,
      opacity: 1,
      y: 0,
      scale: 1.5,
    }
  )

  // Step 2: Pause briefly while "Game Over" is visible
  .to(gameOver, {
    duration: 0.5,
    delay: 0.5, // Slight pause before exit
  })

  // Step 3: Animate "Game Over" out
  .to(gameOver, {
    duration: 0.8,
    opacity: 0,
    scale: 0.9,
    y: -40,
    ease: 'power2.in', // Faster out
    onComplete: () => {
      gameOver.style.display = 'none'; // Hide after fade
    }
  })

  // Step 4: Animate in the "Play Again" button
  .fromTo(
    againButton,
    {
      opacity: 0,
      scale: 0.8,
      y: 100,
      display: 'none',
    },
    {
      display: 'inline-block',
      duration: 1,
      opacity: 1,
      y: 0,
      scale: 1,
      ease: 'back.out(1.7)',
    }
  );
}

export function hideMessage(message) {
  const box = document.getElementById(message);

  gsap.to(
    box,
    {
      duration: 0.5,
      opacity: 0,
      ease: 'power1.inOut',
      y: -16,
      onComplete: () => {
        box.style.display = 'none';
        box.textContent = ''; // Clear the message
      }
    }
  )
}

const scoreDisplayEl = document.getElementById('scoreDisplay');

let previousScore = '000';

/**
 * Creates the digit containers initially (on full render).
 */
export function setupScoreUI(initial = '000') {
  scoreDisplayEl.innerHTML = '';

  for (let i = 0; i < initial.length; i++) {
    const container = document.createElement('div');
    container.classList.add('digit-container');

    const inner = document.createElement('div');
    inner.classList.add('digit-inner');
    inner.textContent = initial[i];

    container.appendChild(inner);
    scoreDisplayEl.appendChild(container);
  }
}

/**
 * Updates the digits, only animating the ones that changed.
 */
export function updateScoreDisplay(newVal) {
  const newScore = String(newVal).padStart(3, '0');

  if (newScore.length !== previousScore.length) {
    setupScoreUI(newScore); // Rebuild if length changes
  }

  // Loop through each digit
  for (let i = 0; i < newScore.length; i++) {
    const newDigit = newScore[i];
    const oldDigit = previousScore[i];
    const container = scoreDisplayEl.children[i];
    const current = container.querySelector('.digit-inner');

    if (newDigit !== oldDigit) {
      // Create a new digit span above
      const nextDigit = document.createElement('div');
      nextDigit.classList.add('digit-inner');
      nextDigit.textContent = newDigit;
      nextDigit.style.transform = 'translateY(100%)';
      container.appendChild(nextDigit);

      // Wait a tick, apply upward animation
      requestAnimationFrame(() => {
        nextDigit.style.transition = 'transform 0.3s ease';
        current.style.transition = 'transform 0.3s ease';
        nextDigit.style.transform = 'translateY(0%)';
        current.style.transform = 'translateY(-100%)';
      });

      // Clean up after animation
      setTimeout(() => {
        container.removeChild(current);
      }, 300);
    }
  }

  previousScore = newScore;
}

/**
 * Call this at the beginning of game
 */

