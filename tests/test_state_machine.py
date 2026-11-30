"""界面状态机测试。"""

from __future__ import annotations

import unittest

from cw_danmaku.models.enums import Screen, State
from cw_danmaku.perception.state_machine import PerceptionSignal, StateMachine


def _signal(screen: Screen, confidence: float = 0.9) -> PerceptionSignal:
    return PerceptionSignal(screen=screen, confidence=confidence)


class StateMachineTest(unittest.TestCase):
    def test_boot_flow(self):
        sm = StateMachine()
        self.assertEqual(sm.state, State.BOOT)
        self.assertEqual(sm.on_window_found(0), State.WAIT_GAME)
        self.assertEqual(sm.state, State.WAIT_GAME)
        self.assertEqual(sm.on_client_stable(0), State.IN_GAME)
        self.assertEqual(sm.state, State.IN_GAME)

    def test_transition_requires_two_frames(self):
        sm = StateMachine()
        sm.on_window_found(0)
        sm.on_client_stable(0)
        self.assertIsNone(sm.feed(_signal(Screen.EVENT_CHOICE), 0))  # 第 1 帧
        self.assertEqual(sm.state, State.IN_GAME)
        self.assertEqual(sm.feed(_signal(Screen.EVENT_CHOICE), 1), State.EVENT_CHOICE)
        self.assertEqual(sm.state, State.EVENT_CHOICE)

    def test_event_choice_exit_requires_three_frames(self):
        sm = StateMachine()
        sm.on_window_found(0)
        sm.on_client_stable(0)
        sm.feed(_signal(Screen.EVENT_CHOICE), 0)
        sm.feed(_signal(Screen.EVENT_CHOICE), 1)
        self.assertEqual(sm.state, State.EVENT_CHOICE)

        self.assertIsNone(sm.feed(_signal(Screen.IN_GAME), 2))
        self.assertIsNone(sm.feed(_signal(Screen.IN_GAME), 3))
        self.assertEqual(sm.state, State.EVENT_CHOICE)
        self.assertEqual(sm.feed(_signal(Screen.IN_GAME), 4), State.IN_GAME)

    def test_low_confidence_goes_unknown_after_timeout(self):
        sm = StateMachine()
        sm.on_window_found(0)
        sm.on_client_stable(0)
        self.assertIsNone(sm.feed(_signal(Screen.EVENT_CHOICE, confidence=0.2), 0))
        self.assertEqual(sm.state, State.IN_GAME)
        self.assertIsNone(sm.feed(_signal(Screen.EVENT_CHOICE, confidence=0.2), 1_000_000_000))
        self.assertEqual(sm.feed(_signal(Screen.EVENT_CHOICE, confidence=0.2), 1_600_000_000), State.UNKNOWN)

    def test_unknown_state_is_silent_until_signal_returns(self):
        sm = StateMachine()
        sm.on_window_found(0)
        sm.on_client_stable(0)
        sm.feed(_signal(Screen.UNKNOWN, 0.1), 0)
        sm.feed(_signal(Screen.UNKNOWN, 0.1), 1_600_000_000)
        self.assertEqual(sm.state, State.UNKNOWN)
        self.assertIsNone(sm.feed(_signal(Screen.SHOP), 2_000_000_000))
        self.assertEqual(sm.feed(_signal(Screen.SHOP), 2_000_000_001), State.SHOP)


if __name__ == "__main__":
    unittest.main()
