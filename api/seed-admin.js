fetch('/api/seed-admin', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    userId: '11f91403-a109-43c1-8b8f-df6feb889eaa',
    password: prompt('Enter your current password')
  })
})
.then(r => r.json())
.then(console.log);