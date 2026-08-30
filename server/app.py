import os
from flask import Flask, request, jsonify, send_from_directory
from sound_engine import SoundEngine
from video_analyzer import VideoAnalyzer

app = Flask(__name__)

# Initialize components
OUTPUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "audio_output"))
sound_engine = SoundEngine(output_dir=OUTPUT_DIR)
video_analyzer = VideoAnalyzer()

@app.after_request
def add_cors_headers(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization'
    response.headers['Access-Control-Allow-Methods'] = 'GET,POST,OPTIONS'
    return response

@app.route('/health', methods=['GET', 'OPTIONS'])
def health():
    if request.method == 'OPTIONS':
        return jsonify({}), 200
    return jsonify({
        "status": "ok",
        "service": "Premiere Pro Local SFX Engine",
        "version": "1.0.0"
    })

@app.route('/analyze', methods=['POST', 'OPTIONS'])
def analyze():
    if request.method == 'OPTIONS':
        return jsonify({}), 200
    try:
        data = request.get_json(force=True) or {}
        frames = data.get("frames", [])
        result = video_analyzer.analyze_sequence(frames)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/generate-sfx', methods=['POST', 'OPTIONS'])
def generate_sfx():
    if request.method == 'OPTIONS':
        return jsonify({}), 200
    try:
        data = request.get_json(force=True) or {}
        event_type = data.get("event_type", "wind")
        duration = float(data.get("duration", 3.0))

        variations = sound_engine.generate_event_sfx_variations(event_type, duration)
        return jsonify({
            "event_type": event_type,
            "duration": duration,
            "variations_count": len(variations),
            "variations": variations
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/audio/<filename>', methods=['GET'])
def get_audio(filename):
    return send_from_directory(OUTPUT_DIR, filename)

if __name__ == '__main__':
    print(f"Starting Local SFX Server on http://127.0.0.1:5000 ...")
    app.run(host='127.0.0.1', port=5000, debug=False)
