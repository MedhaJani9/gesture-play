# Gesture.AI

**Live:** https://medhajani9.github.io/gesture-play/

Real-time hand gesture recognition in the browser. Turn on your webcam and Gesture.AI tracks both hands, draws the 21-point hand landmarks, names the gesture with a confidence score, and lets you play Rock-Paper-Scissors against the computer using only your hand.

Everything runs locally in your browser with MediaPipe Tasks Vision. No video is uploaded and no backend is involved.

## Features

- **Gesture recognition:** detects gestures such as open palm, closed fist, victory, thumbs up and pointing, for up to two hands, with confidence scores.
- **Landmark mode:** renders the 21 skeletal hand landmarks on top of the video feed.
- **Rock-Paper-Scissors:** a game engine driven entirely by recognized hand poses.
- **Gesture history:** a timeline of recognized gestures with timestamps and handedness.

## Tech

React, TypeScript, Vite, Tailwind CSS, MediaPipe Tasks Vision (GPU delegate, running in VIDEO mode).

## Run locally

```bash
npm install
npm run dev     # http://localhost:8080
npm test
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.

## Author

Built by [Medha Jani](https://www.linkedin.com/in/medha-jani-a5b889236/) · [GitHub](https://github.com/medhajani9)
