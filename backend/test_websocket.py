#!/usr/bin/env python3
"""
Simple Python script to test the WebSocket endpoint
Run: python test_websocket.py
"""

import asyncio
import websockets
import json
import sys


async def test_websocket():
    uri = "ws://localhost:8000/ws/transcribe"

    print(f"[*] Connecting to {uri}...")

    try:
        async with websockets.connect(uri) as websocket:
            print("[+] Connected successfully!")

            # Receive initial connection message
            message = await websocket.recv()
            data = json.loads(message)
            print(f"\n[<] Received connection message:")
            print(json.dumps(data, indent=2))

            # Test 1: Send a ping message
            print("\n[>] Test 1: Sending ping message...")
            ping_msg = json.dumps({"type": "ping"})
            await websocket.send(ping_msg)

            response = await websocket.recv()
            data = json.loads(response)
            print(f"[<] Received: {json.dumps(data, indent=2)}")

            # Test 2: Send status request
            print("\n[>] Test 2: Sending status request...")
            status_msg = json.dumps({"type": "status"})
            await websocket.send(status_msg)

            response = await websocket.recv()
            data = json.loads(response)
            print(f"[<] Received: {json.dumps(data, indent=2)}")

            # Test 3: Send simulated audio chunk (binary data)
            print("\n[>] Test 3: Sending simulated audio chunk (4KB binary)...")
            audio_chunk = bytes([i % 256 for i in range(4096)])  # 4KB of test data
            await websocket.send(audio_chunk)

            response = await websocket.recv()
            data = json.loads(response)
            print(f"[<] Received transcription response:")
            print(json.dumps(data, indent=2))

            # Test 4: Send another audio chunk
            print("\n[>] Test 4: Sending another audio chunk...")
            audio_chunk2 = bytes([255 - (i % 256) for i in range(2048)])  # 2KB of test data
            await websocket.send(audio_chunk2)

            response = await websocket.recv()
            data = json.loads(response)
            print(f"[<] Received transcription response:")
            print(json.dumps(data, indent=2))

            print("\n[+] All tests completed successfully!")
            print("\n[i] To test with the HTML client, open: backend/test_websocket.html in your browser")

    except websockets.exceptions.WebSocketException as e:
        print(f"[!] WebSocket error: {e}")
        sys.exit(1)
    except ConnectionRefusedError:
        print(f"[!] Connection refused. Make sure the server is running at {uri}")
        print("    Start the server with: uvicorn app.main:app --reload")
        sys.exit(1)
    except Exception as e:
        print(f"[!] Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    print("Dialex WebSocket Test Script")
    print("=" * 50)
    asyncio.run(test_websocket())
