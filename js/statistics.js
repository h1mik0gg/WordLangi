export function getStatistics(state) {
  const totalAnswers = state.quizResults.reduce((sum,result)=>sum+Number(result.total||0),0);
  const correctAnswers = state.quizResults.reduce((sum,result)=>sum+Number(result.correct||0),0);
  return {
    learnedWords: state.learned.length,
    testsCompleted: state.quizResults.length,
    totalAnswers,
    correctAnswers,
    accuracy: totalAnswers ? Math.round(correctAnswers/totalAnswers*100) : 0,
    activeDays: Object.keys(state.activity||{}).length,
    goalProgress: Math.min(100,Math.round((state.todayCount||0)/(state.todayGoal||30)*100)),
    activityOn(dateKey) { return Number(state.activity?.[dateKey]||0); }
  };
}
