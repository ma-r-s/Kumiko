import json
import os
import re

import trimesh
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from svg.path import parse_path

# Configuration
JSON_FILE = "src/lib/patterns.json"
OUTPUT_DIR = "static/stls"
TARGET_HEIGHT = 11.0  # mm
TARGET_SIDE = 44.0  # mm (Triangle side length)

# Kumiko Standard Dimensions (from SVG viewbox)
# The base equilateral triangle in the SVG logic
# Vertices approx: (144, 0), (288, 250), (0, 250)
# Original Frame Side length ≈ 288 units.
#
# SCALE CORRECTION:
# We are clipping the outer frame (approx 12 units on each side).
# The internal mask width is roughly 276 - 12 = 264 units.
# The user wants the *final insert* to be 44mm side.
# So we map the MASK dimension (264) to the TARGET (44), not the FRAME dimension (288).
# CORRECTED: 264 units was producing ~43mm. Adjusted denominator to 258 to target 44mm.
SVG_SIDE_UNITS = 258.0
SCALE_FACTOR = TARGET_SIDE / SVG_SIDE_UNITS

# SVG Stroke Width was 8 units.
# 8 units * (44mm / 288.44 units) ≈ 1.22 mm thickness
# We can stick with this natural scale or force a specific wall thickness.
# Let's use the natural stroke width from the file for fidelity.


def parse_svg_path_string(svg_string):
    """
    Extracts the 'd' attribute from an SVG string (which might include <path>, <g> tags).
    Returns a list of path strings.
    """
    # Simple regex to find d="..." attributes
    # Note: patterns.json 'pathNoBorder' might be <g><path d="..."/></g> or similar
    paths = re.findall(r'd="([^"]+)"', svg_string)
    return paths


def svg_path_to_shapely(d_string):
    """
    Converts an SVG path d-string to a list of Shapely geometries.
    Approximates curves as line segments.
    """
    try:
        path = parse_path(d_string)
    except Exception as e:
        print(f"Error parsing path: {e}")
        return []

    lines = []
    # Iterate over segments in the path (Line, CubicBezier, etc)
    for segment in path:
        # We need to linearize curves.
        # A simple way is to sample points.
        num_points = 10  # Resolution for curves
        points = []
        for i in range(num_points + 1):
            complex_point = segment.point(i / num_points)
            points.append((complex_point.real, complex_point.imag))

        # In SVG y is down, in 3D/Cartesian y is up.
        # But for STL export we usually map XY to XY.
        # We should flip Y to make it look "right" if we care about orientation,
        # but for an insert, rotation matches the viewer.
        # Let's keep SVG coords for simplicity: (x, y) -> (x, -y) to flip or just (x, y)

        # Scaling
        scaled_points = [(x * SCALE_FACTOR, y * SCALE_FACTOR) for x, y in points]

        if len(scaled_points) >= 2:
            lines.append(LineString(scaled_points))

    return lines


def generate_mesh(pattern_id, svg_content):
    print(f"Generating {pattern_id}...")

    path_strings = parse_svg_path_string(svg_content)
    if not path_strings:
        print(f"  No paths found for {pattern_id}")
        return

    all_lines = []
    for d in path_strings:
        lines = svg_path_to_shapely(d)
        all_lines.extend(lines)

    if not all_lines:
        return

    # Thicken lines to create walls logic FIRST
    # User requested 2mm thickness
    wall_thickness = 2.0

    polygons = []
    for line in all_lines:
        # Buffer creates a polygon around the line (half-width on each side)
        poly = line.buffer(
            wall_thickness / 2.0, cap_style=2, join_style=2
        )  # 2=Flat/Mitre
        polygons.append(poly)

    # Union all wall polygons into one flat shape
    raw_shape = unary_union(polygons)

    # --- CLIPPING / BORDER REMOVAL ---
    # We apply the clipping mask as a "Cookie Cutter" on the thickened geometry.
    # This ensures that no part of the wall protrudes beyond the mask,
    # creating clean flat cuts exactly at the boundary.

    # Optimized for 2mm thickness (stroke-width ~13)
    # Using geometrically accurate equilateral inset of ~7 units (Half-stroke + tolerance)
    # Top Y shift = 14
    # Bottom Y shift = 242.5
    # Side X shift = 12
    mask_points = [
        (144.0 * SCALE_FACTOR, 14.0 * SCALE_FACTOR),
        (276.0 * SCALE_FACTOR, 242.5 * SCALE_FACTOR),
        (12.0 * SCALE_FACTOR, 242.5 * SCALE_FACTOR),
    ]
    clipping_mask = Polygon(mask_points)

    # Strict Intersection
    merged_shape = raw_shape.intersection(clipping_mask)

    # Extrude
    # Trimesh can extrude polygons
    try:
        # Convert shapely polygon to trimesh
        # If merged_shape is MultiPolygon, handle it
        if merged_shape.is_empty:
            return

        # Helper to convert Shapely polygon/multipolygon to extrusion
        def extrude_shapely(shape, height):
            # If MultiPolygon, extrude each part and combine
            if shape.geom_type == "MultiPolygon":
                parts = []
                for poly in shape.geoms:
                    if not poly.is_empty:
                        # Recursively extrude parts if needed, or just extrude this polygon
                        # trimesh.creation.extrude_polygon expects a Polygon object or kwargs
                        # It handles holes if passed correctly
                        mesh_part = trimesh.creation.extrude_polygon(
                            poly, height=height
                        )
                        parts.append(mesh_part)
                if not parts:
                    return None
                if len(parts) == 1:
                    return parts[0]
                return trimesh.util.concatenate(parts)
            elif shape.geom_type == "Polygon":
                return trimesh.creation.extrude_polygon(shape, height=height)
            return None

        mesh = extrude_shapely(merged_shape, height=TARGET_HEIGHT)

        if mesh is None:
            print(f"  Empty Result for {pattern_id}")
            return

        # Export
        filename = os.path.join(OUTPUT_DIR, f"{pattern_id}.stl")
        mesh.export(filename)
        print(f"  Saved {filename}")

    except Exception as e:
        print(f"  Failed to extrude/export {pattern_id}: {e}")


def main():
    if not os.path.exists(OUTPUT_DIR):
        os.makedirs(OUTPUT_DIR)

    with open(JSON_FILE, "r") as f:
        patterns = json.load(f)

    for p in patterns:
        # Use pathNoBorder to get the insert only
        svg = p.get("pathNoBorder", "")
        # Fallback to path if no border version (shouldn't happen with our logic)
        if not svg:
            svg = p.get("path", "")

        generate_mesh(p["id"], svg)


if __name__ == "__main__":
    main()
