import unittest
import os
import sys
import numpy as np

# Ensure server package path is available
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), 'server')))

from server.sound_engine import SoundEngine
from server.video_analyzer import VideoAnalyzer
from server.app import app

class TestAutoSFXGenerator(unittest.TestCase):
    def setUp(self):
        self.output_dir = os.path.abspath("test_audio_output")
        self.sound_engine = SoundEngine(output_dir=self.output_dir)
        self.video_analyzer = VideoAnalyzer()
        self.client = app.test_client()

    def test_video_analyzer(self):
        frames = [{"timestamp": 0.0}, {"timestamp": 4.0}, {"timestamp": 8.0}]
        res = self.video_analyzer.analyze_sequence(frames)
        self.assertIn("events", res)
        self.assertGreater(len(res["events"]), 0)
        self.assertEqual(res["sequence_duration"], 10.0)

    def test_sound_engine_variations(self):
        event_types = ["pluie", "mer", "vent", "pas", "porte", "coup_de_feu", "voiture", "moto", "vegetation", "ville"]
        for evt in event_types:
            variations = self.sound_engine.generate_event_sfx_variations(evt, duration=2.0)
            self.assertEqual(len(variations), 3, f"Event {evt} should produce 3 variations")
            for var in variations:
                self.assertTrue(os.path.exists(var["filepath"]), f"WAV file {var['filepath']} should exist")
                self.assertTrue(var["filepath"].endswith(".wav"))

    def test_flask_endpoints(self):
        # Health endpoint
        response = self.client.get('/health')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['status'], 'ok')

        # Analyze endpoint
        response = self.client.post('/analyze', json={"frames": [{"timestamp": 0.0}]})
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertIn('events', data)

        # Generate SFX endpoint
        response = self.client.post('/generate-sfx', json={"event_type": "pluie", "duration": 2.0})
        self.assertEqual(response.status_code, 200)
        sfx_data = response.get_json()
        self.assertEqual(sfx_data["variations_count"], 3)

if __name__ == '__main__':
    unittest.main()
