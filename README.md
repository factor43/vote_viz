# Election visualisations

Static visualisations of preference distributions.

- [Victorian lower house districts (2026)](victoria_2006/lowerhouse/index.html)
- [Northern Victoria upper house (2026)](victoria_2006/upperhouse/northern-victoria-2026/index.html)

The victoria_2006 directory contains the publishable pages and their data. The source workbooks, local import scripts and Python dependencies are kept separately in data/ and tools/ and excluded from Git. Despite the directory name, these visualisations are for the 2026 election.

To refresh the data locally, use python tools/import_results.py for lower house results or python tools/extract_northern_victoria.py for the supplied Northern Victoria workbook. The latter requires xlrd (installed locally under tools/.vendor).
