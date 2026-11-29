# স্টুডেন্ট রেজাল্ট (Student Result Pro) — Python Offline & Online Guide

## ১. অফলাইনে স্কুলের কম্পিউটারে চালানোর নিয়ম (Offline Local Mode)
1. প্রজেক্ট বিল্ড করুন: `npm run build`
2. পাইথন প্যাকেজ ইনস্টল করুন: `pip install -r python_app/requirements.txt`
3. সার্ভার চালু করুন: `python python_app/app.py`
4. ব্রাউজারে ওপেন করুন: `http://127.0.0.1:3000` (ইন্টারনেট ছাড়াই SQLite ডাটাবেস ও PWA অফলাইন মোডে চলবে!)

## ২. অনলাইনে ক্লাউডে চালানোর নিয়ম (Online Production Mode)
- `gunicorn -w 2 -b 0.0.0.0:$PORT python_app.app:app`
