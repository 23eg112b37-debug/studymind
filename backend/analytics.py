import json
import os
from datetime import datetime

from auth import user_path


def _file():
    return user_path("analytics.json")

def _load():
    if not os.path.exists(_file()):
        return {"quizzes": [], "topics": {}}
    with open(_file(), "r") as f:
        return json.load(f)

def _save(data):
    with open(_file(), "w") as f:
        json.dump(data, f, indent=2)

def save_quiz_result(score: int, total: int, topic: str = "General"):
    data = _load()
    entry = {
        "score": score,
        "total": total,
        "percentage": round((score / total) * 100) if total > 0 else 0,
        "topic": topic,
        "date": datetime.now().isoformat()
    }
    data["quizzes"].append(entry)
    
    # Update topic stats
    if topic not in data["topics"]:
        data["topics"][topic] = {"attempts": 0, "total_score": 0, "total_questions": 0}
    data["topics"][topic]["attempts"] += 1
    data["topics"][topic]["total_score"] += score
    data["topics"][topic]["total_questions"] += total
    
    _save(data)
    return entry

def get_analytics():
    data = _load()
    quizzes = data["quizzes"]
    topics = data["topics"]
    
    # Compute topic performance
    topic_performance = []
    for topic, stats in topics.items():
        avg = round((stats["total_score"] / stats["total_questions"]) * 100) if stats["total_questions"] > 0 else 0
        topic_performance.append({
            "topic": topic,
            "average": avg,
            "attempts": stats["attempts"],
            "status": "strong" if avg >= 75 else "needs_work" if avg >= 50 else "weak"
        })
    
    # Recent quizzes
    recent = quizzes[-10:] if len(quizzes) > 10 else quizzes
    
    # Overall stats
    overall_avg = 0
    if quizzes:
        overall_avg = round(sum(q["percentage"] for q in quizzes) / len(quizzes))
    
    return {
        "overall_average": overall_avg,
        "total_quizzes": len(quizzes),
        "topic_performance": topic_performance,
        "recent_quizzes": list(reversed(recent))
    }
