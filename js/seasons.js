function calendarSeason(date) {
  return ["winter", "spring", "summer", "fall"][
    Math.floor(((date.getMonth() + 1) % 12) / 3)
  ];
}
