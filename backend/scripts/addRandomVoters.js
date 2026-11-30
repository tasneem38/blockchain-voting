require('dotenv').config();
const mongoose = require('mongoose');

const Booth = require('../models/Booth');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

const firstNames = ['Vikram', 'Pooja', 'Karthik', 'Aishwarya', 'Rohit', 'Sneha', 'Manish', 'Divya', 'Sanjay', 'Tanvi'];
const lastNames = ['Hegde', 'Kulkarni', 'Bhat', 'Deshmukh', 'Shetty', 'Patel', 'Menon', 'Iyer', 'Verma', 'Gowda'];

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB Atlas...');

    const booths = await Booth.find({});
    if (!booths.length) {
      console.error('No booths found!');
      process.exit(1);
    }

    console.log(`Found ${booths.length} available booths:`, booths.map(b => `${b.boothId} (${b.location})`).join(', '));

    // Find highest voter number
    const allUsers = await User.find({}, 'voterId').lean();
    let maxId = 0;
    allUsers.forEach(u => {
      const match = u.voterId && u.voterId.match(/VOTER-(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxId) maxId = num;
      }
    });

    const newVoters = [];
    for (let i = 1; i <= 5; i++) {
      const nextNum = maxId + i;
      const formattedNum = String(nextNum).padStart(3, '0');
      const voterId = 'VOTER-' + formattedNum;

      // Random booth selection
      const randomBooth = booths[Math.floor(Math.random() * booths.length)];
      
      const fName = firstNames[Math.floor(Math.random() * firstNames.length)];
      const lName = lastNames[Math.floor(Math.random() * lastNames.length)];
      const fullName = fName + ' ' + lName;
      const email = `${fName.toLowerCase()}.${lName.toLowerCase()}${nextNum}@test.com`;
      const aadhaarLast4 = String(Math.floor(1000 + Math.random() * 9000));
      const wardDigits = randomBooth.wardNumber ? randomBooth.wardNumber.replace(/\D/g, '') : '172';
      const epicNumber = `KA/01/${wardDigits}/10${formattedNum}`;

      // Create voter (pre-save hook hashes password)
      const user = await User.create({
        voterId,
        password: 'Test@1234',
        email,
        fullName,
        epicNumber,
        aadhaarLast4,
        boothId: randomBooth._id,
        hasVoted: false
      });

      // Update booth voter count
      await Booth.findByIdAndUpdate(randomBooth._id, { $inc: { voterCount: 1 } });

      // Add audit log
      await AuditLog.create({
        action: 'ADMIN_ADD_VOTER',
        actorId: 'ADMIN-001',
        actorRole: 'SUPER_ADMIN',
        boothId: randomBooth.boothId,
        success: true,
        metadata: { note: `Randomly assigned to ${randomBooth.boothId} (${randomBooth.location})` }
      });

      newVoters.push({
        voterId,
        fullName,
        email,
        boothId: randomBooth.boothId,
        location: randomBooth.location,
        constituency: randomBooth.constituency
      });
      console.log(`✅ Created: ${voterId} | ${fullName} | Assigned to: ${randomBooth.boothId} (${randomBooth.location})`);
    }

    const totalCount = await User.countDocuments();
    console.log(`\n🎉 Successfully added 5 new voters! Total voters now in database: ${totalCount}`);
    console.log('\n--- NEW VOTERS SUMMARY ---');
    console.table(newVoters);

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('ERROR:', err);
    process.exit(1);
  }
}

run();
