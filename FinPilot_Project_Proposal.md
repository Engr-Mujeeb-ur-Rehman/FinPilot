# Adaptive AI-Based Financial Decision Support and Portfolio Risk Optimization System

## 1. Problem Statement

Beginner and small-scale retail investors struggle to make informed investment decisions because stock-market data, financial news, and portfolio risks are often analyzed separately.

This makes it difficult to understand market conditions and assess potential losses.

An affordable, intelligent system is needed to combine this information and provide clear, explainable, and risk-aware decision support.

---

## 2. Basic Idea of Your Work

The project will develop a mobile app that uses AI to analyze historical stock prices, technical indicators, and financial-news sentiment.

It will predict whether a stock may rise or fall and assess the risk and diversification of the user’s portfolio.

The system will compare previous predictions with actual outcomes to evaluate and improve its models over time.

Users will view predictions, confidence levels, portfolio suggestions, and simple explanations through the app.

---

## 3. Objectives

1. **To develop** an AI model that combines stock-market data, technical indicators, and news sentiment to predict stock-price direction.

2. **To design** a mobile application that presents understandable predictions, portfolio-risk analysis, and suggested investment allocations.

3. **To implement** an adaptive learning and explanation mechanism that evaluates past predictions, retrains models when appropriate, and explains prediction results.

---

## 4. Tech Stack You Are Using

- **Mobile Application:** React Native with Expo and TypeScript; Expo Go for initial testing.
- **Backend:** Python and FastAPI to connect the mobile app with the AI and analysis services.
- **Market Data and Processing:** yfinance, Pandas, and NumPy.
- **AI and Analytics:** Scikit-learn and XGBoost for prediction, FinBERT for news sentiment, SHAP for explanations, and SciPy for portfolio optimization.
- **Database and Historical Memory:** SQLite for storing records and FAISS for retrieving similar historical market situations.
- **Development Tools:** VS Code, GitHub, and Google Colab.
- **Hardware and Deployment:** A standard laptop or desktop running the Python backend and an Android phone for testing over the same Wi-Fi network.

---

## 5. Proposed Solution

1. **User Input:** The user enters stock symbols, portfolio holdings, and their preferred risk level through the mobile app.

2. **Data Collection:** The backend collects historical stock prices and available financial-news headlines.

3. **AI Analysis:** The system calculates technical indicators, analyzes news sentiment, and predicts the possible direction of a stock.

4. **Portfolio Analysis:** It checks investment risk, asset relationships, and diversification, then suggests an allocation that meets the selected constraints.

5. **Results:** The app displays predictions, confidence levels, risk summaries, charts, and suggestions with simple explanations.

6. **Adaptive Learning:** The system stores predictions and compares them with actual outcomes. When sufficient new data is available, it retrains a candidate model and replaces the existing model only if validation requirements are met.

---

## Working Flow

**User Input**  
↓  
**Data Collection**  
↓  
**AI and Portfolio Analysis**  
↓  
**Results in the Mobile App**  
↓  
**Outcome Evaluation and Model Improvement**
