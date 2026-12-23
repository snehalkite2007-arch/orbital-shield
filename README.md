# Exam & Lab Viva Prep Operator

A full-stack study and viva drill web application that helps students organize subjects and modules, upload college PDF notes to generate viva/exam questions, add manual flashcards, and review due cards.

## Live Demo

- **Frontend App:** [https://viva-prep-operator-frontend.onrender.com](https://viva-prep-operator-frontend.onrender.com)
- **Backend API Docs:** [https://viva-prep-operator.onrender.com/docs](https://viva-prep-operator.onrender.com/docs)
- **LIVE DEMO :** https://viva-prep-operator-1.onrender.com

## Features

- **Subject & Module Management:** Create and organize subjects and modules (e.g., `OPERATING SYSTEM` / `CSC307`) with filtering across all subjects.
- **PDF Notes Upload & Question Generation:** Upload college PDF notes directly to a selected module to parse text (`pypdf`) and generate viva/exam practice cards.
- **Manual Viva / Exam Cards:** Add custom viva or exam questions and answers directly to any module.
- **Due for Review Queue:** Track and drill cards that are currently due for review.

## Tech Stack

- **Backend:** Python 3.12, FastAPI, Uvicorn, SQLAlchemy, SQLite, Pydantic, `python-multipart`, `pypdf`
- **Frontend:** React, Vite

## Project Structure

```text
viva-prep-operator/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── models.py
│   │   └── scheduler.py
│   ├── requirements.txt
│   └── seed_data.py
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   └── App.css
    ├── .env.production
    ├── index.html
    ├── package.json
    └── vite.config.js

