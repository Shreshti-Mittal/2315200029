

const axios = require("axios");
const CONFIG = {
  email:          "shreshti.mittal_cs23@gla.ac.in",  
  name:           "Shreshti Mittal",
  mobileNo:       "9634779181",                      
  githubUsername: "Shreshti-Mittal",             
  rollNo:         "2315200029",                 
  accessCode:     "RPsgYt",               
};


async function register() {
  console.log("━".repeat(50));
  console.log("STEP 1: Registering...");
  console.log("━".repeat(50));

  try {
    const res = await axios.post(`${BASE}/register`, CONFIG);
    const data = res.data;

    console.log("\n Registration successful!\n");
    console.log("SAVE THESE — YOU CANNOT RETRIEVE THEM AGAIN:");
    console.log("━".repeat(50));
    console.log(`clientID     : ${data.clientID}`);
    console.log(`clientSecret : ${data.clientSecret}`);
    console.log("━".repeat(50));

    return { clientID: data.clientID, clientSecret: data.clientSecret };
  } catch (err) {
    const msg = err.response?.data || err.message;
    console.error("\n Registration failed:", JSON.stringify(msg, null, 2));
    console.log("\nIf it says 'already registered', skip to Step 2 with your saved clientID/clientSecret");
    throw err;
  }
}

async function getToken(clientID, clientSecret) {
  console.log("\n━".repeat(50));
  console.log("STEP 2: Getting access token...");
  console.log("━".repeat(50));

  try {
    const res = await axios.post(`${BASE}/auth`, {
      email:        CONFIG.email,
      name:         CONFIG.name,
      rollNo:       CONFIG.rollNo,
      accessCode:   CONFIG.accessCode,
      clientID,
      clientSecret,
    });

    const token = res.data.access_token;
    console.log("\n Token obtained!\n");
    console.log("━".repeat(50));
    console.log("YOUR ACCESS TOKEN:");
    console.log(token);
    console.log("━".repeat(50));
    console.log("\nRun your scripts like this:");
    console.log(`$env:API_TOKEN="${token}"`);
    console.log("node test.js");
    console.log("node demo.js");
    console.log("node scheduler.js");
    console.log("node priority_inbox.js");

    return token;
  } catch (err) {
    const msg = err.response?.data || err.message;
    console.error("\n Auth failed:", JSON.stringify(msg, null, 2));
    throw err;
  }
}

async function main() {
  const { clientID, clientSecret } = await register();
  await getToken(clientID, clientSecret);
}

main();