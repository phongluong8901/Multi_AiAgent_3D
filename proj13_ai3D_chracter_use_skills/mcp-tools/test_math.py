"""Kiểm tra Math Studio trong thư mục SQLite tạm, không sửa tiến độ của người dùng."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent / 'servers' / 'math'))
import server as math_server


class MathTest(unittest.TestCase):
    def test_algebra(self):
        for text, operation, expected in (
            ("(x+1)^2=x^2+2*x+1", "verify", "0"),
            ("1/3+1/4", "simplify", "7/12"),
            ("x^2=4", "solve", "{-2, 2}"),
            ("1/x=1/x", "solve", "Union(Interval.open(-oo, 0), Interval.open(0, oo))"),
            ("sqrt(x)=sqrt(x)", "solve", "Interval(0, oo)"),
            ("x*x", "integrate", "x**3/3"),
            ("sin(x)", "differentiate", "cos(x)"),
            ("2*x+6", "factor", "2*(x + 3)"),
        ):
            with self.subTest(text=text):
                reply = math_server.math_symbolic(text, operation)
                self.assertEqual(reply.get('result'), expected, reply)

    def test_invalid(self):
        for text in ('0^0', '1/0', 'y/y=1', 'nonsense(123)'):
            self.assertIn('error', math_server.math_symbolic(text, "solve"))

    def test_retry(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {"LOCALAPPDATA": tmp}):
            for _ in range(2):
                math_server.math_record_attempt('t1', 'algebra', 'abc', True, 9, 1)
            # Bài làm hơn 30 ngày trước đồng bộ lại không được cộng vào tháng hiện tại.
            math_server.math_record_attempt('old', 'algebra', 'abc', False, 12, 0, recorded_at=1)
            row = math_server.math_study_summary()['topics'][0]
            self.assertEqual((row['attempts'], row['seconds'], row['helped']), (1, 9, 1))
            with self.assertRaises(ValueError):
                math_server.math_record_attempt('t2', 'algebra', 'abc', False, -1, 0)


if __name__ == '__main__':
    unittest.main()

