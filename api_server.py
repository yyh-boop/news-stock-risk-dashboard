#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""兼容启动入口：python api_server.py（实现位于 backend/server.py）。"""

from backend.server import app, main

__all__ = ["app", "main"]

if __name__ == "__main__":
    main()
