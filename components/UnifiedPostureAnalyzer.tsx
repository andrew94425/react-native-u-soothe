import { Pose, PostureType, UnifiedPostureResult } from "@/types/types";
import { analyzePosture } from "@/utils/pose-analyzer";
import * as Speech from "expo-speech";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

interface UnifiedPostureAnalyzerProps {
  pose: Pose | null;
  onAnalysisComplete?: (result: UnifiedPostureResult) => void;
}

/**
 * 統一的姿勢分析組件 - 僅負責語音反饋
 * 實時分析並通過語音播放坐、站、躺三種姿勢的改進建議
 */
const UnifiedPostureAnalyzer: React.FC<UnifiedPostureAnalyzerProps> = ({
  pose,
  onAnalysisComplete,
}) => {
  const [result, setResult] = useState<UnifiedPostureResult | null>(null);
  const lastSpeechTime = useRef<number>(0);
  const lastSpokenFeedback = useRef<string>("");
  const lastPostureType = useRef<PostureType | null>(null);
  const isInBufferPeriod = useRef<boolean>(false);
  const newPostureDetectionCount = useRef<number>(0);
  const STABLE_POSTURE_THRESHOLD = 3; // 連續檢測N次相同新姿勢才視為穩定

  const getFeedbackForSpeech = useCallback((analysisResult: UnifiedPostureResult): string | null => {
    if (analysisResult.primaryPosture === PostureType.UNKNOWN) return null;

    const feedback = (() => {
      switch (analysisResult.primaryPosture) {
        case PostureType.SITTING:
          return analysisResult.detectedPostures.sitting?.postureFeedback || [];
        case PostureType.STANDING:
          return analysisResult.detectedPostures.standing?.postureFeedback || [];
        case PostureType.LYING:
          return analysisResult.detectedPostures.lying?.postureFeedback || [];
        default:
          return [];
      }
    })();

    if (feedback.length === 0) return null;

    // 只在姿勢不良時播放語音
    let isPoorPosture = false;
    switch (analysisResult.primaryPosture) {
      case PostureType.SITTING:
        isPoorPosture = analysisResult.detectedPostures.sitting?.isProperPosture === false;
        break;
      case PostureType.STANDING:
        isPoorPosture = analysisResult.detectedPostures.standing?.isProperPosture === false;
        break;
      case PostureType.LYING:
        isPoorPosture = analysisResult.detectedPostures.lying?.isProperPosture === false;
        break;
    }

    if (!isPoorPosture) return null;

    return feedback[0];
  }, []);

  useEffect(() => {
    if (!pose) return;

    const analysisResult = analyzePosture(pose);
    setResult(analysisResult);

    if (onAnalysisComplete) {
      onAnalysisComplete(analysisResult);
    }

    // 檢測姿勢是否改變
    if (lastPostureType.current !== analysisResult.primaryPosture) {
      lastPostureType.current = analysisResult.primaryPosture;
      isInBufferPeriod.current = true; // 進入緩衝期
      newPostureDetectionCount.current = 1; // 新姿勢計數器重置為1
      lastSpokenFeedback.current = ""; // 重置上一次的反饋，以便在新姿勢中播報
      return; // 姿勢改變時直接返回，進入緩衝期
    }

    // 如果在緩衝期內，累加新姿勢的檢測次數
    if (isInBufferPeriod.current) {
      newPostureDetectionCount.current++;
      
      // 當連續檢測到相同新姿勢達到閾值時，結束緩衝期
      if (newPostureDetectionCount.current >= STABLE_POSTURE_THRESHOLD) {
        isInBufferPeriod.current = false; // 緩衝期結束
        newPostureDetectionCount.current = 0;
      } else {
        return; // 仍在緩衝期，不播報
      }
    }

    // 語音指導邏輯（緩衝期結束後才執行）
    const now = Date.now();
    
    // 每5秒最多播放一次，且反饋信息必須不同
    if (now - lastSpeechTime.current > 5000) {
      const feedback = getFeedbackForSpeech(analysisResult);
      if (feedback && feedback !== lastSpokenFeedback.current) {
        Speech.speak(feedback, {
          language: 'zh-CN',
          pitch: 1.0,
          rate: 0.8,
        });
        lastSpeechTime.current = now;
        lastSpokenFeedback.current = feedback;
      }
    }
  }, [pose, onAnalysisComplete, getFeedbackForSpeech]);

  // 此組件僅負責語音播放，不渲染UI
  return <View />;
};

export default UnifiedPostureAnalyzer;
