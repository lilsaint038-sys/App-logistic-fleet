import React, { useState, useEffect } from 'react';

const DispatchDashboard = ({ user }) => {
    // Example state
    const [dispatchList, setDispatchList] = useState([]);
    useEffect(() => {
        // Fetch dispatch data here
        // setDispatchList(fetchedData);
    }, []);

    return (
        <div>
            <h2>Dispatch Dashboard</h2>
            <p>Welcome, {user?.full_name || 'User'}!</p>
            <ul>
                {dispatchList.map((item, index) => (
                    <li key={index}>{item.name}</li>
                ))}
            </ul>
        </div>
    );
};

export default DispatchDashboard;