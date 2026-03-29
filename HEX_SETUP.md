# Hex Embedded Analytics Setup

Embed a Hex.tech dashboard into the Dialex `/global-stats` page showing global debate analytics: win rates, logical fallacies, and Hume emotional data.

---

## Step 1: Export Data from Backend

Start the backend, then export all user and debate data:

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

```bash
curl http://localhost:8000/api/history/export -o debate_data.json
```

This returns a JSON with two arrays:
- `users` — name, email, elo, wins, losses, created_at
- `debates` — full debate history with topic, side, difficulty, score, elo_change, result, duration, strengths, improvements, user_name, user_email

---

## Step 2: Create Hex Project

1. Go to [hex.tech](https://hex.tech) and sign in (or create a free account)
2. Create a **New Project**
3. Click **Data sources** in the left panel → **Upload file** → upload `debate_data.json`
4. Hex will auto-parse the JSON — you'll get `users` and `debates` as dataframes

---

## Step 3: Build Charts

Add Python cells in your Hex project for each visualization:

### Chart 1: Win Rate vs AI Difficulty

```python
import pandas as pd
import plotly.express as px

df = pd.DataFrame(debates)
win_rate = df.groupby('difficulty')['result'].apply(lambda x: (x == 'win').mean() * 100).reset_index()
win_rate.columns = ['Difficulty', 'Win Rate (%)']

# Order difficulties logically
order = ['easy', 'medium', 'hard', 'expert']
win_rate['Difficulty'] = pd.Categorical(win_rate['Difficulty'], categories=order, ordered=True)
win_rate = win_rate.sort_values('Difficulty')

fig = px.bar(win_rate, x='Difficulty', y='Win Rate (%)',
             title='Win Rate vs AI Difficulty',
             color='Win Rate (%)',
             color_continuous_scale='Viridis')
fig.show()
```

### Chart 2: Most Common Logical Fallacies

```python
# If logical_fallacies are stored in debate history:
from collections import Counter

fallacies = []
for d in debates:
    if 'logical_fallacies' in d and d['logical_fallacies']:
        fallacies.extend(d['logical_fallacies'])

if fallacies:
    counts = Counter(fallacies).most_common(10)
    df_f = pd.DataFrame(counts, columns=['Fallacy', 'Count'])
    fig = px.bar(df_f, x='Count', y='Fallacy', orientation='h',
                 title='Most Common Logical Fallacies',
                 color='Count', color_continuous_scale='Reds')
    fig.update_layout(yaxis={'categoryorder': 'total ascending'})
    fig.show()
else:
    print("No logical fallacies data yet. Extend SaveDebateRequest to include fallacies.")
```

### Chart 3: Average Hume Nervousness Score during Rebuttals

```python
# Requires adding Hume emotion snapshots to debate history.
# Once stored, you can plot:
#
# nervousness = []
# for d in debates:
#     if 'emotions' in d:
#         calmness = next((e['value'] for e in d['emotions'] if e['name'] == 'Calmness'), None)
#         if calmness is not None:
#             nervousness.append({'topic': d['topic'], 'nervousness': 100 - calmness})
#
# df_n = pd.DataFrame(nervousness)
# fig = px.box(df_n, y='nervousness', title='Nervousness Distribution Across Debates')
# fig.show()

print("Add Hume emotion data to /api/history/save to enable this chart.")
```

### Bonus Chart: ELO Progression Over Time

```python
df = pd.DataFrame(debates)
df['date'] = pd.to_datetime(df['date'])
df = df.sort_values('date')

fig = px.line(df, x='date', y='elo_after', color='user_name',
              title='ELO Rating Over Time',
              labels={'elo_after': 'ELO', 'date': 'Date'})
fig.show()
```

---

## Step 4: Publish the Hex App

1. Click **Publish** (top-right corner in Hex)
2. Choose **Published App**
3. Set visibility (anyone with the link, or specific users)
4. Copy the **embed URL** — it looks like:
   ```
   https://app.hex.tech/<workspace-id>/app/<app-slug>/latest
   ```

---

## Step 5: Embed in Next.js

Add the embed URL to your frontend environment:

```bash
# frontend/.env.local
NEXT_PUBLIC_HEX_APP_URL=https://app.hex.tech/your-workspace/app/your-app-slug/latest
```

Restart the dev server:

```bash
cd frontend
npm run dev
```

Navigate to `/global-stats` — the Hex dashboard will render in the embedded iframe.

---

## Extending the Data

To get richer Hex charts, extend `SaveDebateRequest` in `backend/app/api/history.py` to also save:

- `emotions: List[dict]` — Hume emotion snapshots (Confidence, Conviction, Calmness, Engagement)
- `logical_fallacies: List[str]` — from K2 Think V2 analysis
- `round_scores: List[dict]` — per-round ratings (Opening, Rebuttal, Closing)

Then re-export and refresh your Hex data source.
