# Demo Microservice Capabilities

## Overview
The Demo microservice demonstrates integration with the Valkey message bus, periodic publishing of test messages, and subscription to topics for message handling. It serves as an example for custom data models and message processing.

## Capabilities

- **Valkey Integration:** Connects to Valkey for pub/sub messaging.
- **Topic Subscription:** Subscribes to "test_string" and "test_data" topics, handling both string and structured messages.
- **Message Publishing:** Periodically publishes string and custom DemoMessage data to the message bus.
- **Custom Data Handling:** Demonstrates parsing and type-checking of custom Pydantic-based messages.
- **Logging:** Uses a centralized logger for debug and info output.
- **Scheduled Tasks:** Uses the `schedule` library to automate periodic publishing.
- **Graceful Loop Execution:** Runs scheduled tasks and message bus operations in a continuous loop.

## Integration

- Uses Valkey for message bus communication.
- Relies on configuration and models from the `tide` package.