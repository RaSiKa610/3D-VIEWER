from pathlib import Path
import unittest

import cv2
import numpy as np

from floorplan_to_json import detect, extract

SAMPLES = Path(__file__).resolve().parents[2] / "blueprints"


def room(weight=6):
    image = np.full((400, 800, 3), 255, dtype=np.uint8)
    cv2.rectangle(image, (80, 40), (720, 360), (0, 0, 0), weight)
    return image


class FloorPlanTests(unittest.TestCase):
    def test_single_centerline_per_wall(self):
        for weight in (1, 6, 18):
            for image in (room(weight), 255 - room(weight)):
                with self.subTest(weight=weight, background=image[0, 0, 0]):
                    walls = detect(image)
                    self.assertEqual(len(walls), 4)
                    self.assertEqual(sorted(y for x, y, u, v, t in walls if y == v), [40, 360])
                    self.assertEqual(sorted(x for x, y, u, v, t in walls if x == u), [80, 720])
                    self.assertTrue(all(abs(t - weight) <= 1 for *_, t in walls))

    def test_opening_and_partition(self):
        image = room(10)
        cv2.line(image, (400, 40), (400, 360), (0, 0, 0), 5)
        image[160:220, 390:410] = 255
        walls = detect(image)
        partition = sorted((y, v, t) for x, y, u, v, t in walls if x == u == 400)
        self.assertEqual(len(partition), 2)
        self.assertEqual(partition[0][1], 159)
        self.assertEqual(partition[1][0], 220)
        self.assertEqual(len(walls), 6)

    def test_rotated_scan(self):
        image = np.full((700, 900, 3), 255, np.uint8)
        corners = cv2.boxPoints(((450, 350), (600, 300), 12)).round().astype(np.int32)
        cv2.polylines(image, [corners], True, (0, 0, 0), 7)
        walls = detect(image)
        self.assertEqual(len(walls), 4)
        lengths = sorted(np.hypot(x - u, y - v) for x, y, u, v, t in walls)
        np.testing.assert_allclose(lengths, [300, 300, 600, 600], atol=12)

    def test_large_portrait(self):
        image = cv2.resize(room(), (2400, 1200)).transpose(1, 0, 2)
        result, _ = extract(image)
        self.assertEqual((result["imageWidth"], result["imageHeight"]), (1200, 2400))
        self.assertEqual(len(result["walls"]), 4)

    def test_blank(self):
        with self.assertRaisesRegex(ValueError, "No walls"):
            extract(np.full((240, 320, 3), 255, np.uint8))

    def test_sample_floor_layout(self):
        # Hand-measured openings and axes in the supplied L-shaped plan.
        image = cv2.imread(str(SAMPLES / "floor.jpg"))
        walls = detect(image)
        self.assertEqual(len(walls), 15)
        spans = sorted((x, u) for x, y, u, v, t in walls if abs(y - 343) < 2 and y == v)
        np.testing.assert_allclose(spans, [(182, 540), (628, 698), (786, 1064)], atol=2)
        self.assertTrue(all(max(y, v) < 770 for x, y, u, v, t in walls))

    def test_all_examples_have_bounded_geometry(self):
        for path in SAMPLES.iterdir():
            if path.suffix.lower() not in {".png", ".jpg"}:
                continue
            with self.subTest(path=path):
                plan, _ = extract(cv2.imread(str(path)))
                self.assertGreater(len(plan["walls"]), 3)
                for wall in plan["walls"]:
                    self.assertTrue(all(0 <= value <= 1 for value in wall.values()))
                    self.assertGreater(wall["thickness"], 0)


if __name__ == "__main__":
    unittest.main()
