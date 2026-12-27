"""Prints config.ini for one processor type."""
import json
import sys

app = json.load(open("app.json"))
print(json.dumps({
    "id": app["id"],
    "icon": f"/images/icons/{app['id']}.svg",
    "publisher": app["publisher"],
    "exec": True,
    "type": "iframe",
    "path": f"/{app['id']}/",
    "resize": True,
    "maxmin": True,
    "width": 1120,
    "height": 780,
    "help": app["repo"] + "#readme",
    "version": app["version"],
    "beta": False,
    "low_version": "7.0",
    "category": ["Utilities"],
    "relation": [],
    "platform": sys.argv[1],
    "official": app["repo"],
    "application_type": "deb",
    "system_id": app["id"],
    "package": app["id"],
    "user": app["id"],
    "allow_open_in_mobile": False,
}, indent=2, ensure_ascii=False))
