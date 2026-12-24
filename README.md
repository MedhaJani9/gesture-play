# Gesture.AI

**Live:** https://medhajani9.github.io/gesture-play/

Real-time hand gesture recognition in the browser. Turn on your webcam and Gesture.AI tracks both hands, draws the 21-point hand landmarks, names the gesture with a confidence score, and lets you play Rock-Paper-Scissors against the computer using only your hand.

Everything runs locally in your browser with MediaPipe Tasks Vision. No video is uploaded and no backend is involved.

## Features

- **Gesture recognition:** detects gestures such as open palm, closed fist, victory, thumbs up and pointing, for up to two hands, with confidence scores.
- **Landmark mode:** renders the 21 skeletal hand landmarks on top of the video feed.
- **Rock-Paper-Scissors:** a game engine driven entirely by recognized hand poses.
- **Gesture history:** a timeline of recognized gestures with timestamps and handedness.
- **Teach your own gesture:** name a new hand shape (🖖 Spock, 🤙 Call me…), hold it up, and the app learns it from 30 frames, right in the browser.

## How "Teach a Gesture" works

1. **Pose descriptor.** Each frame, MediaPipe's 21 metric 3D hand landmarks (`worldLandmarks`) are made relative to the wrist, scaled to unit size, and left hands are mirrored onto right hands. Position, distance from the camera and which hand you use don't matter; shape and rotation do (👍 ≠ 👎).
2. **k-nearest neighbours.** New frames are matched against your examples (k = 5, distance-weighted vote). Training is instant. If a frame is further from every gesture than that gesture's typical spread, the answer is "unknown" instead of a forced guess.
3. **Honest accuracy.** The panel reports leave-one-out accuracy, where each example is classified by the others while excluding near-duplicate frames from the same recording burst, and flags gestures that get confused with each other.
4. **Private.** Only the 63 numbers per example are stored, in `localStorage`. No images are saved or sent.

Taught gestures are kept separate from MediaPipe's 7 built-in ones, so Rock-Paper-Scissors is unaffected.

## Tech

React, TypeScript, Vite, Tailwind CSS, MediaPipe Tasks Vision (GPU delegate, running in VIDEO mode), Vitest + Testing Library.

## Run locally

```bash
npm install
npm run dev     # http://localhost:8080
npm test
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.

## Author

Built by [Medha Jani](https://www.linkedin.com/in/medha-jani-a5b889236/) · [GitHub](https://github.com/medhajani9)
