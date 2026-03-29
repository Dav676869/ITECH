#!/bin/bash
# iTECify Startup Script for Linux/Mac

echo "🚀 iTECify - Collaborative Code Editor Setup"
echo "==========================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16 or higher."
    exit 1
fi

echo "✓ Node.js version: $(node --version)"
echo "✓ npm version: $(npm --version)"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed."
    exit 1
fi

# Install dependencies
echo ""
echo "📦 Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    echo "✓ Dependencies installed successfully"
else
    echo "❌ Failed to install dependencies"
    exit 1
fi

# Create projects directory if it doesn't exist
if [ ! -d "projects" ]; then
    echo "📁 Creating projects directory..."
    mkdir -p projects
fi

# Start the server
echo ""
echo "🌟 Starting iTECify Server..."
echo "📍 Server will run on: http://localhost:3000"
echo ""

npm start
