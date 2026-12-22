# Lăutar Studio (SoloScore AI)

Experimental browser interface for reviewing solo music transcriptions, with an emphasis on traditional Eastern European music and ornaments.

## Current capabilities
- MP3 selection and playback (up to 80 MiB).
- Import and review of compatible JSON transcription reports.
- Note timeline, ornament labels, confidence scores and synthesized playback.
- Optional HTTPS connection to a compatible transcription backend using a user-provided bearer token.
- Download controls for server-generated MIDI, MusicXML and PDF files.

## Run locally
From this directory, run `python -m http.server 8000` and open http://localhost:8000 in a browser.

## Limitations
This repository contains the frontend only. The transcription backend and model weights are not included. New audio transcription requires a compatible external server. Original musical demonstration files and benchmark data are withheld pending rights and provenance review. No accuracy, adoption or download statistics are claimed. The UI is currently in Romanian.

## Roadmap
Document and release the backend where redistribution is permitted; add original or openly licensed examples, automated tests, and reproducible evaluation.

## Licensing
A license has not yet been selected. Public availability alone does not grant permission to reuse or redistribute the code.
