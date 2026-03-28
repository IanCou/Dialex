# Dialex Backend

FastAPI backend for the Dialex application.

## Setup

### Prerequisites
- Python 3.10 or higher
- pip

### Installation

1. Create a virtual environment:
```bash
python -m venv venv
```

2. Activate the virtual environment:
- Windows:
```bash
venv\Scripts\activate
```
- macOS/Linux:
```bash
source venv/bin/activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

## Running the Application

### Development Mode

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at:
- API: http://localhost:8000
- Interactive API docs (Swagger): http://localhost:8000/docs
- Alternative API docs (ReDoc): http://localhost:8000/redoc

## Project Structure

```
backend/
├── app/
│   ├── api/              # API routes
│   │   ├── __init__.py
│   │   └── routes.py
│   ├── core/             # Core configuration
│   │   ├── __init__.py
│   │   └── config.py
│   ├── models/           # Database models
│   │   └── __init__.py
│   ├── schemas/          # Pydantic schemas
│   │   └── __init__.py
│   ├── __init__.py
│   └── main.py          # Application entry point
├── .env.example         # Environment variables template
├── .gitignore
├── README.md
└── requirements.txt     # Python dependencies
```

## API Endpoints

- `GET /` - Root endpoint
- `GET /health` - Health check
- `GET /api/` - API root
- `GET /api/ping` - Ping endpoint

## Testing

```bash
pytest
```
