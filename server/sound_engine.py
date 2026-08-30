import os
import wave
import math
import random
import numpy as np

class SoundEngine:
    def __init__(self, output_dir="audio_output", sample_rate=44100):
        self.output_dir = output_dir
        self.sample_rate = sample_rate
        if not os.path.exists(output_dir):
            os.makedirs(output_dir)

    def _save_wav(self, filename, samples):
        """Save normalized float samples (-1.0 to 1.0) into 16-bit PCM WAV file"""
        filepath = os.path.join(self.output_dir, filename)

        # Clip samples to prevent distortion
        samples = np.clip(samples, -1.0, 1.0)

        # Convert float to 16-bit integers
        pcm_data = (samples * 32767).astype(np.int16)

        with wave.open(filepath, 'w') as wav_file:
            wav_file.setnchannels(1)  # Mono
            wav_file.setsampwidth(2)  # 16-bit
            wav_file.setframerate(self.sample_rate)
            wav_file.writeframes(pcm_data.tobytes())

        return filepath

    def _apply_envelope(self, samples, attack=0.05, release=0.1):
        """Apply ADSR envelope to avoid clicks"""
        total_samples = len(samples)
        attack_samples = int(self.sample_rate * attack)
        release_samples = int(self.sample_rate * release)

        envelope = np.ones(total_samples, dtype=np.float32)

        if attack_samples > 0 and attack_samples < total_samples:
            envelope[:attack_samples] = np.linspace(0.0, 1.0, attack_samples)

        if release_samples > 0 and release_samples < total_samples:
            envelope[-release_samples:] = np.linspace(1.0, 0.0, release_samples)

        return samples * envelope

    def _simple_lowpass(self, samples, cutoff_ratio=0.2):
        """Simple IIR lowpass filter"""
        alpha = min(1.0, max(0.01, cutoff_ratio))
        filtered = np.zeros_like(samples)
        last = 0.0
        for i in range(len(samples)):
            filtered[i] = last + alpha * (samples[i] - last)
            last = filtered[i]
        return filtered

    def _generate_rain(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        # White noise base
        noise = np.random.uniform(-0.5, 0.5, num_samples)

        # Filter cutoff & density based on variation
        cutoffs = [0.15, 0.25, 0.35]
        drop_density = [0.002, 0.005, 0.008]

        cutoff = cutoffs[variation_idx % len(cutoffs)]
        filtered_rain = self._simple_lowpass(noise, cutoff)

        # Add random individual raindrop clicks
        drops = np.zeros(num_samples)
        density = drop_density[variation_idx % len(drop_density)]
        drop_indices = np.random.choice(num_samples, size=int(num_samples * density), replace=False)
        drops[drop_indices] = np.random.uniform(0.3, 0.8, size=len(drop_indices))

        combined = filtered_rain * 0.7 + drops * 0.3
        return self._apply_envelope(combined, attack=0.1, release=0.2)

    def _generate_sea(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Wave swell frequency (e.g. 0.2 Hz = 5 sec wave period)
        wave_rates = [0.15, 0.2, 0.25]
        wave_rate = wave_rates[variation_idx % len(wave_rates)]

        swell = (np.sin(2 * np.pi * wave_rate * t) + 1.0) / 2.0

        # Pinkish noise simulation
        noise = np.random.uniform(-0.6, 0.6, num_samples)
        filtered_noise = self._simple_lowpass(noise, 0.12 + 0.05 * variation_idx)

        sea_sound = filtered_noise * (0.3 + 0.7 * swell)
        return self._apply_envelope(sea_sound, attack=0.2, release=0.3)

    def _generate_wind(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Gust modulation
        gust_freq = 0.3 + variation_idx * 0.15
        gust = (np.sin(2 * np.pi * gust_freq * t) + np.cos(2 * np.pi * (gust_freq * 0.5) * t) + 2) / 4.0

        noise = np.random.uniform(-0.5, 0.5, num_samples)
        cutoff = 0.08 + variation_idx * 0.05
        filtered_wind = self._simple_lowpass(noise, cutoff)

        wind_sound = filtered_wind * gust
        return self._apply_envelope(wind_sound, attack=0.2, release=0.2)

    def _generate_footsteps(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        samples = np.zeros(num_samples)

        # Step interval
        step_interval = 0.5 + variation_idx * 0.1  # seconds per step
        step_samples_len = int(self.sample_rate * 0.08) # 80ms per step impact

        t_step = np.linspace(0, 0.08, step_samples_len, endpoint=False)

        # Step surface frequency pitch variation
        base_freqs = [120, 180, 240] # gravel, wood, pavement pitch
        base_freq = base_freqs[variation_idx % len(base_freqs)]

        current_t = 0.1
        while current_t < duration - 0.2:
            start_idx = int(current_t * self.sample_rate)
            end_idx = min(num_samples, start_idx + step_samples_len)
            actual_len = end_idx - start_idx

            if actual_len > 0:
                step_noise = np.random.uniform(-0.4, 0.4, actual_len)
                step_thud = np.sin(2 * np.pi * base_freq * t_step[:actual_len]) * np.exp(-t_step[:actual_len] * 40)
                step_sound = (step_noise * 0.4 + step_thud * 0.6)
                samples[start_idx:end_idx] += step_sound

            current_t += step_interval + random.uniform(-0.03, 0.03)

        return self._apply_envelope(samples, attack=0.01, release=0.05)

    def _generate_door(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Creak pitch & duration
        creak_freq = 180 + variation_idx * 70
        creak_duration = 0.6 + variation_idx * 0.2

        samples = np.zeros(num_samples)
        creak_samples_num = int(self.sample_rate * creak_duration)

        if creak_samples_num < num_samples:
            t_creak = t[:creak_samples_num]
            # Creak frequency modulation
            creak_sig = np.sin(2 * np.pi * (creak_freq + 30 * np.sin(2 * np.pi * 15 * t_creak)) * t_creak)
            creak_sig *= np.exp(-t_creak * 2)

            # Door slam/latch impact at end
            slam_idx = creak_samples_num
            slam_len = int(self.sample_rate * 0.05)
            if slam_idx + slam_len < num_samples:
                t_slam = np.linspace(0, 0.05, slam_len, endpoint=False)
                slam_sig = np.random.uniform(-0.8, 0.8, slam_len) * np.exp(-t_slam * 60)
                samples[slam_idx:slam_idx+slam_len] += slam_sig

            samples[:creak_samples_num] += creak_sig * 0.5

        return self._apply_envelope(samples, attack=0.02, release=0.05)

    def _generate_gunshot(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Initial transient crack
        crack_len = int(self.sample_rate * 0.02)
        crack = np.random.uniform(-1.0, 1.0, crack_len)

        # Low frequency boom
        boom_freq = 60 + variation_idx * 25
        boom = np.sin(2 * np.pi * boom_freq * t) * np.exp(-t * (8 - variation_idx))

        # Tail reverb echo
        tail = np.random.uniform(-0.3, 0.3, num_samples) * np.exp(-t * (4 - variation_idx * 0.5))
        tail = self._simple_lowpass(tail, 0.15)

        samples = boom * 0.6 + tail * 0.4
        samples[:crack_len] += crack * 0.8

        return self._apply_envelope(samples, attack=0.001, release=0.1)

    def _generate_car(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Engine RPM pitch variation
        base_rpm_freq = 70 + variation_idx * 20
        engine_rumble = (np.sin(2 * np.pi * base_rpm_freq * t) +
                         0.5 * np.sin(2 * np.pi * (base_rpm_freq * 2) * t) +
                         0.25 * np.sin(2 * np.pi * (base_rpm_freq * 3) * t))

        # Tire roll / wind noise
        noise = np.random.uniform(-0.3, 0.3, num_samples)
        filtered_tire = self._simple_lowpass(noise, 0.2)

        samples = engine_rumble * 0.5 + filtered_tire * 0.3
        return self._apply_envelope(samples, attack=0.1, release=0.1)

    def _generate_motorcycle(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        t = np.linspace(0, duration, num_samples, endpoint=False)

        # Higher pitched, raspier engine sound
        rpm_freq = 130 + variation_idx * 30
        engine = (np.sin(2 * np.pi * rpm_freq * t) +
                  0.7 * np.sin(2 * np.pi * (rpm_freq * 2) * t) +
                  0.4 * np.sin(2 * np.pi * (rpm_freq * 4) * t))

        # Exhaust pulses
        exhaust_pulse = np.sign(np.sin(2 * np.pi * (rpm_freq / 2) * t)) * 0.2

        samples = engine * 0.5 + exhaust_pulse * 0.3
        return self._apply_envelope(samples, attack=0.05, release=0.1)

    def _generate_vegetation(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        # Rustling leaves / foliage rustle
        noise = np.random.uniform(-0.5, 0.5, num_samples)

        # High pass / crisp rustle modulation
        rustle_freq = 1.5 + variation_idx * 0.8
        t = np.linspace(0, duration, num_samples, endpoint=False)
        rustle_env = (np.sin(2 * np.pi * rustle_freq * t) + 1.2) / 2.2

        filtered_rustle = noise - self._simple_lowpass(noise, 0.3)
        samples = filtered_rustle * rustle_env * 0.6
        return self._apply_envelope(samples, attack=0.05, release=0.08)

    def _generate_city(self, duration, variation_idx):
        num_samples = int(self.sample_rate * duration)
        # Low background traffic rumble + ambient noise
        noise = np.random.uniform(-0.4, 0.4, num_samples)
        city_rumble = self._simple_lowpass(noise, 0.08)

        # Random distant horn / car pass by event based on variation
        t = np.linspace(0, duration, num_samples, endpoint=False)
        horn_freq = 320 + variation_idx * 50
        horn_start = duration * 0.3
        horn_len = 0.4

        horn_sig = np.zeros(num_samples)
        h_start_idx = int(horn_start * self.sample_rate)
        h_end_idx = min(num_samples, h_start_idx + int(horn_len * self.sample_rate))

        if h_end_idx > h_start_idx:
            t_horn = t[h_start_idx:h_end_idx] - horn_start
            horn_sig[h_start_idx:h_end_idx] = (np.sin(2 * np.pi * horn_freq * t_horn) +
                                                np.sin(2 * np.pi * (horn_freq * 1.2) * t_horn)) * 0.15

        samples = city_rumble * 0.7 + horn_sig * 0.3
        return self._apply_envelope(samples, attack=0.1, release=0.1)

    def generate_event_sfx_variations(self, event_type, duration=3.0):
        """
        Generates exactly 3 variations of SFX for a given event type.
        Returns list of variation dicts with filepath and properties.
        """
        generators = {
            "pluie": self._generate_rain,
            "rain": self._generate_rain,
            "mer": self._generate_sea,
            "sea": self._generate_sea,
            "vent": self._generate_wind,
            "wind": self._generate_wind,
            "pas": self._generate_footsteps,
            "footsteps": self._generate_footsteps,
            "porte": self._generate_door,
            "door": self._generate_door,
            "coup_de_feu": self._generate_gunshot,
            "gunshot": self._generate_gunshot,
            "voiture": self._generate_car,
            "car": self._generate_car,
            "moto": self._generate_motorcycle,
            "motorcycle": self._generate_motorcycle,
            "vegetation": self._generate_vegetation,
            "ville": self._generate_city,
            "city": self._generate_city
        }

        generator_fn = generators.get(event_type.lower(), self._generate_wind)
        variations = []

        for v_idx in range(3):
            samples = generator_fn(duration, v_idx)
            filename = f"sfx_{event_type.lower()}_v{v_idx + 1}_{int(duration*10)}s.wav"
            filepath = self._save_wav(filename, samples)

            variations.append({
                "variation_id": v_idx + 1,
                "name": f"Variation {v_idx + 1}",
                "filepath": os.path.abspath(filepath),
                "filename": filename,
                "pitch_shift": (v_idx - 1) * 2,  # -2, 0, +2 semitones representation
                "filter_type": ["Doux", "Standard", "Intense"][v_idx]
            })

        return variations
