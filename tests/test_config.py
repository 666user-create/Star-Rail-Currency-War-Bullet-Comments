"""配置与 Profile 测试。"""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from cw_danmaku.config.profile import Profile, ProfileError
from cw_danmaku.config.settings import Settings

PROFILE_PATH = Path(__file__).resolve().parents[1] / "config" / "profiles" / "1920x1080@100.json"


class SettingsTest(unittest.TestCase):
    def test_settings_defaults(self):
        settings = Settings()
        self.assertEqual(settings.profile, "1920x1080@100")
        self.assertEqual(settings.capture.fps, 10)
        self.assertFalse(settings.llm.enabled)
        self.assertEqual(settings.overlay.hotkey_toggle, "F8")

    def test_settings_from_dict(self):
        settings = Settings.from_dict(
            {"capture": {"fps": 20, "target_title": "X"}, "llm": {"enabled": True}}
        )
        self.assertEqual(settings.capture.fps, 20)
        self.assertEqual(settings.capture.target_title, "X")
        self.assertTrue(settings.llm.enabled)

    def test_settings_to_dict_roundtrip(self):
        data = Settings().to_dict()
        self.assertEqual(data["overlay"]["top_band"], [0.06, 0.16])


class ProfileTest(unittest.TestCase):
    def test_profile_example_loads(self):
        profile = Profile.from_json(PROFILE_PATH.read_text(encoding="utf-8"))
        self.assertEqual(profile.name, "1920x1080@100")
        self.assertEqual(profile.width, 1920)
        self.assertIsNotNone(profile.roi("option_title"))
        self.assertIsNotNone(profile.anchor("event_choice_title"))

    def test_roi_bounds_enforced(self):
        with self.assertRaises(ProfileError):
            Profile.from_dict(
                {
                    "name": "bad",
                    "width": 1920,
                    "height": 1080,
                    "rois": {"x": {"x": 0.0, "y": 0.0, "w": 1.5, "h": 0.1}},
                }
            )

    def test_profile_safe_bands_default(self):
        profile = Profile.from_dict({"name": "t", "width": 1920, "height": 1080})
        self.assertEqual(profile.safe_top, (0.06, 0.16))
        self.assertEqual(profile.safe_bottom, (0.84, 0.94))

    def test_profile_to_dict_shape(self):
        profile = Profile.from_dict({"name": "t", "width": 1920, "height": 1080})
        data = profile.to_dict()
        self.assertEqual(data["rois"], {})
        json.dumps(data, ensure_ascii=False)


if __name__ == "__main__":
    unittest.main()
