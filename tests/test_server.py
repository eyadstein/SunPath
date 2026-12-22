# Unit checks for server.py helpers (stdlib only). Run: python -m unittest discover -s tests -p "test_*.py"
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server


def fixture(e_y=1720.0, e_m=None):
    if e_m is None:
        e_m = [120.0] * 11 + [160.0]
    return {
        "inputs": {"location": {"latitude": 30.0444, "longitude": 31.2357}},
        "outputs": {
            "totals": {"fixed": {"E_y": e_y}},
            "monthly": {"fixed": [{"month": i + 1, "E_m": v} for i, v in enumerate(e_m)]},
        },
    }


class PvgisNormalizeTests(unittest.TestCase):
    def test_normalizes_annual_and_monthly_yield(self):
        params = server.parse_pvgis_query({"peakpower": ["5"]})
        out = server.normalize_pvgis(fixture(), params)
        self.assertTrue(out["ok"])
        self.assertAlmostEqual(out["yieldKwhPerKwp"], 1720.0 / 5)
        self.assertEqual(len(out["monthlyKwhPerKwp"]), 12)
        self.assertAlmostEqual(out["monthlyKwhPerKwp"][0], 120.0 / 5)
        self.assertAlmostEqual(sum(out["monthlyShares"]), 1.0, places=9)
        self.assertAlmostEqual(out["monthlyShares"][11], 160.0 / (120.0 * 11 + 160.0))
        self.assertIn("PVGIS", out["source"])

    def test_rejects_missing_or_non_numeric_outputs(self):
        for bad in (None, {}, {"outputs": {}}, fixture(e_y=None), fixture(e_m=[1, 2, 3])):
            with self.assertRaises(ValueError):
                server.normalize_pvgis(bad, {"peakpower": 1})

    def test_rejects_zero_or_negative_totals(self):
        with self.assertRaises(ValueError):
            server.normalize_pvgis(fixture(e_y=0), {"peakpower": 1})
        with self.assertRaises(ValueError):
            server.normalize_pvgis(fixture(e_y=-5), {"peakpower": 1})


class PvgisQueryTests(unittest.TestCase):
    def test_defaults_match_panel_model(self):
        params = server.parse_pvgis_query({})
        self.assertEqual(params["lat"], 30.0444)
        self.assertEqual(params["lon"], 31.2357)
        self.assertEqual(params["angle"], 18)
        self.assertEqual(params["aspect"], 0)
        self.assertEqual(params["loss"], 14)
        self.assertEqual(params["peakpower"], 1)

    def test_parses_explicit_values(self):
        params = server.parse_pvgis_query({
            "lat": ["30.05"], "lon": ["31.23"], "angle": ["20"], "aspect": ["-10"],
            "loss": ["15"], "peakpower": ["4.5"],
        })
        self.assertAlmostEqual(params["peakpower"], 4.5)
        self.assertEqual(params["angle"], 20)
        self.assertEqual(params["aspect"], -10)

    def test_rejects_bad_values(self):
        bad_queries = [
            {"lat": ["91"]}, {"lon": ["-181"]}, {"lat": ["abc"]},
            {"angle": ["-1"]}, {"angle": ["91"]}, {"aspect": ["181"]},
            {"loss": ["-1"]}, {"loss": ["101"]}, {"peakpower": ["0"]},
            {"peakpower": ["-2"]}, {"peakpower": ["1000001"]},
        ]
        for query in bad_queries:
            with self.assertRaises(ValueError, msg=str(query)):
                server.parse_pvgis_query(query)


if __name__ == "__main__":
    unittest.main()
