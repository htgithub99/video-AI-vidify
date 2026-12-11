import json
import os
import sys
import tkinter as tk
try:
    from .dialog_focus import open_dialog_root
except ImportError:
    from dialog_focus import open_dialog_root
from tkinter import filedialog

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

def main():
    root = open_dialog_root()
    folder = filedialog.askdirectory(
        parent=root,
        title="Chọn thư mục cha chứa các Page Facebook",
        mustexist=True,
    )
    root.destroy()
    if not folder:
        return 0
    print(json.dumps({"folderPath": os.path.normpath(folder)}, ensure_ascii=True))
    return 0

if __name__ == "__main__":
    sys.exit(main())
