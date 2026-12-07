Clean clip (no burned captions) cut from public/social/ig/w5/reel-before-after.mp4:
ffmpeg -i reel-before-after.mp4 -t 6.5 -vf "crop=552:980:264:380,scale=720:1280:flags=lanczos" -c:v libx264 -crf 16 -c:a aac before-after-clean.mp4
AI-generated presenter: always show the AI label when it is published.
words.json = hand-timed transcript, input for tools/social/record-demo.mjs. Candidate for the home "sample video" button (pending the user OK).
