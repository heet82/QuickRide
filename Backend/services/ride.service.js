const captainModel = require("../models/captain.model");
const rideModel = require("../models/ride.model");
const mapService = require("./map.service");
const crypto = require("crypto");

const getFare = async (pickup, destination) => {
  if (!pickup || !destination) {
    throw new Error("Pickup and destination are required");
  }

  const distanceTime = await mapService.getDistanceTime(pickup, destination);

  const baseFare = {
    auto: 30,
    car: 50,
    bike: 20,
  };

  const perKmRate = {
    auto: 10,
    car: 15,
    bike: 8,
  };

  const perMinuteRate = {
    auto: 2,
    car: 3,
    bike: 1.5,
  };

  const fare = {
    auto: Math.round(
      baseFare.auto +
        (distanceTime.distance.value / 1000) * perKmRate.auto +
        (distanceTime.duration.value / 60) * perMinuteRate.auto
    ),
    car: Math.round(
      baseFare.car +
        (distanceTime.distance.value / 1000) * perKmRate.car +
        (distanceTime.duration.value / 60) * perMinuteRate.car
    ),
    bike: Math.round(
      baseFare.bike +
        (distanceTime.distance.value / 1000) * perKmRate.bike +
        (distanceTime.duration.value / 60) * perMinuteRate.bike
    ),
  };

  return { fare, distanceTime };
};

module.exports.getFare = getFare;

function getOtp(num) {
  function generateOtp(num) {
    const otp = crypto
      .randomInt(Math.pow(10, num - 1), Math.pow(10, num))
      .toString();
    return otp;
  }
  return generateOtp(num);
}

module.exports.createRide = async ({
  user,
  pickup,
  destination,
  vehicleType,
}) => {
  if (!user || !pickup || !destination || !vehicleType) {
    throw new Error("All fields are required");
  }

  try {
    const { fare, distanceTime } = await getFare(pickup, destination);

    // Full fare shown to user
    const fullFare = fare[vehicleType];

    // Commission split: 90% to captain, 10% to admin
    const driverFare = Math.round(fullFare * 0.9);
    const adminCommission = fullFare - driverFare;

    const ride = rideModel.create({
      user,
      pickup,
      destination,
      otp: getOtp(6),
      fare: fullFare,
      driverFare,
      adminCommission,
      vehicle: vehicleType,
      distance: distanceTime.distance.value,
      duration: distanceTime.duration.value,
    });

    return ride;
  } catch (error) {
    throw new Error("Error occured while creating ride.");
  }
};

// when ride request is accepted by captain
module.exports.confirmRide = async ({ rideId, captain }) => {
  if (!rideId) {
    throw new Error("Ride id is required");
  }

  try {
    const acceptedRide = await rideModel.findOneAndUpdate(
      {
        _id: rideId,
        status: "pending",
      },
      {
        status: "accepted",
        captain: captain._id,
      },
      { new: true }
    );

    if (!acceptedRide) {
      const existingRide = await rideModel.findById(rideId).select("status captain");

      if (!existingRide) {
        throw new Error("Ride not found");
      }

      if (
        existingRide.status === "accepted" &&
        existingRide.captain &&
        existingRide.captain.toString() !== captain._id.toString()
      ) {
        throw new Error("The ride is accepted by another captain before you. Better luck next time.");
      }

      throw new Error(`Ride cannot be accepted while it is ${existingRide.status}`);
    }

    const captainData = await captainModel.findOne({ _id: captain._id });

    if (
      captainData &&
      !captainData.rides.some((existingRideId) => existingRideId.toString() === rideId.toString())
    ) {
      captainData.rides.push(rideId);
      await captainData.save();
    }

    const ride = await rideModel
      .findOne({
        _id: rideId,
      })
      .populate("user")
      .populate("captain")
      .select("+otp");

    if (!ride) {
      throw new Error("Ride not found");
    }

    return ride;
  } catch (error) {
    console.log(error)
    throw new Error("Error occured while confirming ride.");
  }
};

module.exports.startRide = async ({ rideId, otp, captain }) => {
  if (!rideId || !otp) {
    throw new Error("Ride id and OTP are required");
  }

  const ride = await rideModel
    .findOne({
      _id: rideId,
    })
    .populate("user")
    .populate("captain")
    .select("+otp");

  if (!ride) {
    throw new Error("Ride not found");
  }

  if (!ride.captain || ride.captain._id.toString() !== captain._id.toString()) {
    throw new Error("You are not assigned to this ride");
  }

  if (ride.status !== "accepted") {
    throw new Error("Ride not accepted");
  }

  if (ride.otp !== otp) {
    throw new Error("Invalid OTP");
  }

  const updatedRide = await rideModel.findOneAndUpdate(
    {
      _id: rideId,
      captain: captain._id,
    },
    {
      status: "ongoing",
    },
    { new: true }
  )
    .populate("user")
    .populate("captain")
    .select("+otp");

  return updatedRide;
};

module.exports.endRide = async ({ rideId, captain }) => {
  if (!rideId) {
    throw new Error("Ride id is required");
  }

  const ride = await rideModel
    .findOne({
      _id: rideId,
      captain: captain._id,
    })
    .populate("user")
    .populate("captain")
    .select("+otp");

  if (!ride) {
    throw new Error("Ride not found");
  }

  if (ride.status !== "ongoing") {
    throw new Error("Ride not ongoing");
  }

  const updatedRide = await rideModel.findOneAndUpdate(
    {
      _id: rideId,
      captain: captain._id,
    },
    {
      status: "completed",
    },
    { new: true }
  )
    .populate("user")
    .populate("captain")
    .select("+otp");

  return updatedRide;
};
