import os
import re

# Define file paths
css_path = 'tailwind.css'
dist_html_path = 'dist/index.html'
output_path = 'index.html'

# Read the content of the files
with open(css_path, 'r') as f:
    css_content = f.read()

with open(dist_html_path, 'r') as f:
    dist_html_content = f.read()

# Extract the javascript from the dist/index.html file
script_pattern = re.compile(r'<script type="module" crossorigin>(.*?)</script>', re.DOTALL)
js_match = script_pattern.search(dist_html_content)
js_content = js_match.group(1) if js_match else ''

# Create the final HTML content
html_content = f"""
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Nexus Studio</title>
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;800&display=swap" rel="stylesheet">
    <style>{css_content}</style>
  </head>
  <body class="bg-gray-900">
    <div id="root"></div>
    <script>{js_content}</script>
  </body>
</html>
"""

# Write the final result to the index.html file
with open(output_path, 'w') as f:
    f.write(html_content)
